import { schema } from '@paisaroll/db';
import { and, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../core/db';
import { errors } from '../core/errors';
import { clearOtpLockout } from '../modules/auth/otp-service';
import {
  adjustCoins,
  adjustmentByKey,
  coinBalanceBody,
  coinErrors,
  ledgerRows,
} from '../modules/coins';
import { currentConsents } from '../modules/consents/consent-service';
import { listDevices, revokeSessions } from '../modules/devices/device-service';
import { istToday, lockUser } from '../modules/tracker';
import { findReferrer, findUserByPhoneHmac } from '../modules/users/user-service';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import type { StaffContext } from './http';
import { maskedPhoneFor, maskEmail, nameInitials } from './mask';
import { otpLockedUntil } from './ports';

const { users, privacyRequests, sessions, devices: deviceRows, auditLog } = schema;

/** Sessions a revoke would end, per install id: not revoked, not rotated, not expired. */
async function liveSessionsByInstall(db: DbOrTx, userId: string, now: Date) {
  const rows = await db
    .select({ installId: deviceRows.installId, n: count() })
    .from(sessions)
    .innerJoin(deviceRows, eq(deviceRows.id, sessions.deviceId))
    .where(
      and(
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        isNull(sessions.rotatedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .groupBy(deviceRows.installId);
  return new Map(rows.map((r) => [r.installId, r.n]));
}
type UserRow = typeof users.$inferSelect;

/** Who did it, why, and the request it came from: every audited action carries these. */
export interface StaffAction {
  staff: StaffContext;
  reason: string;
  requestId: string;
}

/** The coins the member can spend today, as the app shows them: expired lots don't count. */
async function coinBalance(deps: AdminDeps, userId: string, db: DbOrTx = deps.db) {
  const rows = await ledgerRows(db, userId);
  return coinBalanceBody(rows, istToday(deps.clock), []).balance;
}

export async function findUser(db: DbOrTx, userId: string): Promise<UserRow> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row) throw errors.notFound();
  return row;
}

function toSummary(deps: AdminDeps, user: UserRow) {
  return {
    id: user.id,
    phoneMasked: maskedPhoneFor(user.status, () => deps.phoneCipher.decrypt(user.phoneEnc)),
    nameInitials: nameInitials(user.name),
    createdAt: user.createdAt.toISOString(),
    status: user.status,
  };
}

/** A-01: exact match through the phone HMAC; there is no partial search (PRD §13.2). */
export async function searchByPhone(deps: AdminDeps, phone: string) {
  const user = await findUserByPhoneHmac(deps.db, deps.phoneHash(phone));
  return { users: user ? [toSummary(deps, user)] : [] };
}

/**
 * "98765 43210", "+91 98765-43210" or "098765 43210" → "+919876543210" (E.164); anything that
 * isn't a full Indian mobile number → null. The SPA's `normalisePhone` follows the same rule.
 */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, '').replace(/^(\+91|0)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/**
 * A-01 (POST, CC-1 F): exactly one of a full phone number, a user ID or an invite code; the
 * contract refuses anything else. Exact matches only, masked as the detail view is. Not audited
 * (WS-10 open question 5: only writes and reveals are).
 */
export async function findUsers(
  deps: AdminDeps,
  query: {
    phone?: string | undefined;
    userId?: string | undefined;
    inviteCode?: string | undefined;
  },
) {
  if (query.phone !== undefined) {
    const phone = normalisePhone(query.phone);
    if (!phone) throw errors.invalidRequest();
    return searchByPhone(deps, phone);
  }
  const id = query.userId ?? (await findReferrer(deps.db, query.inviteCode));
  const [user] = id ? await deps.db.select().from(users).where(eq(users.id, id)).limit(1) : [];
  return { users: user ? [toSummary(deps, user)] : [] };
}

/** A-02: the masked support view. No money amounts, entries or assessment internals. */
export async function userDetail(deps: AdminDeps, userId: string) {
  const user = await findUser(deps.db, userId);
  const [consents, devices, live, lockedUntil, coins, requests] = await Promise.all([
    currentConsents(deps.db, user.id),
    listDevices(deps.db, user.id),
    liveSessionsByInstall(deps.db, user.id, deps.clock.now()),
    otpLockedUntil(deps.db, user.phoneHmac, deps.clock.now()),
    coinBalance(deps, user.id),
    deps.db
      .select()
      .from(privacyRequests)
      .where(eq(privacyRequests.userId, user.id))
      .orderBy(desc(privacyRequests.requestedAt)),
  ]);
  return {
    ...toSummary(deps, user),
    emailMasked: maskEmail(user.email),
    consents: consents.map((row) => ({
      type: row.type,
      status: row.status,
      updatedAt: row.createdAt.toISOString(),
    })),
    devices: devices.map((d) => ({
      platform: d.platform,
      appVersion: d.appVersion,
      lastSeenAt: d.lastSeenAt,
      active: d.active,
      liveSessions: live.get(d.deviceId) ?? 0,
    })),
    otpLockedUntil: lockedUntil?.toISOString() ?? null,
    coinBalance: coins,
    privacyRequests: requests.map((r) => ({
      id: r.id,
      kind: r.kind,
      status: r.status,
      requestedAt: r.requestedAt.toISOString(),
    })),
  };
}

type RevealField = 'phone' | 'email' | 'name';

/**
 * A-03: decrypts the contact details and records the reveal in the same transaction. With a
 * `field`, only that one is decrypted and returned (data minimisation, CC-1 F); without one, all
 * three, for callers that don't send a field yet. The audit row names the fields that had a value
 * and the reason code, never a value.
 */
export async function revealContact(
  deps: AdminDeps,
  userId: string,
  request: { field?: RevealField | undefined; reasonCode?: string | undefined },
  action: StaffAction,
) {
  return deps.db.transaction(async (tx) => {
    const user = await findUser(tx, userId);
    // A deleted account holds only pseudonyms (retention §7.3): nothing to reveal.
    if (user.status === 'deleted') throw errors.notFound();
    const all = {
      phone: () => deps.phoneCipher.decrypt(user.phoneEnc),
      email: () => user.email,
      name: () => user.name,
    };
    const asked: RevealField[] = request.field ? [request.field] : ['phone', 'email', 'name'];
    const contact = Object.fromEntries(asked.map((f) => [f, all[f]()])) as {
      phone?: string;
      email?: string | null;
      name?: string | null;
    };
    const fields = asked.filter((f) => contact[f] !== null);
    await writeAudit(tx, {
      ...action,
      action: 'user.reveal',
      at: deps.clock.now(),
      targetUserId: user.id,
      details: {
        fields: fields.join(','),
        ...(request.reasonCode ? { reasonCode: request.reasonCode } : {}),
      },
    });
    return contact;
  });
}

/** A-04: signs the user out on every device (they must sign in again with an OTP). */
export async function revokeAllSessions(deps: AdminDeps, userId: string, action: StaffAction) {
  await deps.db.transaction(async (tx) => {
    const user = await findUser(tx, userId);
    const now = deps.clock.now();
    await revokeSessions(tx, { userId: user.id }, 'admin_revoke', now);
    await writeAudit(tx, {
      ...action,
      action: 'user.sessions.revoke',
      at: now,
      targetUserId: user.id,
    });
  });
}

/** A-04: clears the number's 15-minute OTP lock. */
export async function unlockOtp(deps: AdminDeps, userId: string, action: StaffAction) {
  await deps.db.transaction(async (tx) => {
    const user = await findUser(tx, userId);
    const now = deps.clock.now();
    const wasLocked = (await otpLockedUntil(tx, user.phoneHmac, now)) !== null;
    await clearOtpLockout(tx, user.phoneHmac, now);
    await writeAudit(tx, {
      ...action,
      action: 'user.otp.unlock',
      at: now,
      targetUserId: user.id,
      details: { wasLocked },
    });
  });
}

/** The audit row of a coin adjustment: its member, reason code and reason. */
async function adjustmentAudit(db: DbOrTx, ledgerEntryId: string) {
  const [row] = await db
    .select({ reason: auditLog.reason, details: auditLog.details })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, 'coins.adjust'),
        sql`${auditLog.details}->>'ledgerEntryId' = ${ledgerEntryId}`,
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * A-06: adds or removes coins with a reason (PRD §13.6) through WS6's coin module (request R-5).
 * It moves coins, so it is idempotent (security §8): a retry with the same key returns the first
 * result; the key on another member, amount, reason code or reason is 409. The audit row keeps
 * the reason code with the reason. Coins have no cash value (product rule 7).
 */
export async function adjustMemberCoins(
  deps: AdminDeps,
  body: { userId: string; coins: number; reasonCode: string; reason: string },
  idempotencyKey: string,
  action: Omit<StaffAction, 'reason'>,
) {
  return deps.db.transaction(async (tx) => {
    const user = await findUser(tx, body.userId);
    if (user.status === 'deleted') throw errors.notFound();
    await lockUser(tx, user.id);
    const prior = await adjustmentByKey(tx, idempotencyKey);
    if (prior) {
      const audit = await adjustmentAudit(tx, prior.id);
      const same =
        prior.userId === user.id &&
        prior.coins === body.coins &&
        audit?.details?.['reasonCode'] === body.reasonCode &&
        audit?.reason === body.reason;
      if (!same) throw coinErrors.idempotencyKeyReused();
      return { ledgerEntryId: prior.id, coinBalance: await coinBalance(deps, user.id, tx) };
    }
    const ledgerEntryId = await adjustCoins(tx, deps, user.id, {
      coins: body.coins,
      on: istToday(deps.clock),
      actor: `staff:${action.staff.id}`,
      idempotencyKey,
    });
    if (ledgerEntryId === null) throw coinErrors.insufficientCoins();
    await writeAudit(tx, {
      ...action,
      action: 'coins.adjust',
      at: deps.clock.now(),
      targetUserId: user.id,
      reason: body.reason,
      details: { reasonCode: body.reasonCode, coins: body.coins, ledgerEntryId },
    });
    return { ledgerEntryId, coinBalance: await coinBalance(deps, user.id, tx) };
  });
}
