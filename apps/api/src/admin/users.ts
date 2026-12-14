import { schema } from '@paisaroll/db';
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import type { DbOrTx } from '../core/db';
import { errors } from '../core/errors';
import { clearOtpLockout } from '../modules/auth/otp-service';
import { coinBalanceBody, ledgerRows } from '../modules/coins';
import { currentConsents } from '../modules/consents/consent-service';
import { listDevices, revokeSessions } from '../modules/devices/device-service';
import { istToday } from '../modules/tracker';
import { findUserByPhoneHmac } from '../modules/users/user-service';
import { writeAudit } from './audit';
import type { AdminDeps } from './deps';
import type { StaffContext } from './http';
import { maskedPhoneFor, maskEmail, nameInitials } from './mask';
import { otpLockedUntil } from './ports';

const { users, privacyRequests, sessions, devices: deviceRows } = schema;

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
async function coinBalance(deps: AdminDeps, userId: string) {
  const rows = await ledgerRows(deps.db, userId);
  return coinBalanceBody(rows, istToday(deps.clock), []).balance;
}

async function findUser(db: DbOrTx, userId: string): Promise<UserRow> {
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

/** A-03: decrypts the contact details and records the reveal in the same transaction. */
export async function revealContact(deps: AdminDeps, userId: string, action: StaffAction) {
  return deps.db.transaction(async (tx) => {
    const user = await findUser(tx, userId);
    // A deleted account holds only pseudonyms (retention §7.3): nothing to reveal.
    if (user.status === 'deleted') throw errors.notFound();
    const contact = {
      phone: deps.phoneCipher.decrypt(user.phoneEnc),
      email: user.email,
      name: user.name,
    };
    const fields = ['phone', ...(user.email ? ['email'] : []), ...(user.name ? ['name'] : [])];
    await writeAudit(tx, {
      ...action,
      action: 'user.reveal',
      at: deps.clock.now(),
      targetUserId: user.id,
      details: { fields: fields.join(',') },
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
