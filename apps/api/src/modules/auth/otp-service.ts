import { schema } from '@paisaroll/db';
import { and, desc, eq, gt, gte, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { addMs, DAY_MS, istDayStart } from '../../core/clock';
import { generateOtp } from '../../core/crypto';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { AppError, errors } from '../../core/errors';
import type { AuthContext } from '../../core/http';
import { errorFields } from '../../core/logger';
import { AUTH_LIMITS, OTP_POLICY } from '../../core/policy';
import { enforceLimit } from '../../core/rate-limit';
import type { OtpChannel } from './otp-sender';

const { otpRequests, otpLockouts, users } = schema;

export type OtpPurpose = (typeof schema.otpPurpose.enumValues)[number];
export type Outcome<T> = { ok: true; value: T } | { ok: false; error: AppError };
type OtpRow = typeof otpRequests.$inferSelect;

const seconds = (ms: number) => ms / 1000;

/** Serialises everything that reads or changes one number's OTP state. */
async function lockNumber(tx: Tx, phoneHmac: Buffer) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${phoneHmac.toString('hex')}, 0))`,
  );
}

/** Seconds left on the number's lock, or null when it isn't locked. */
async function lockRemaining(tx: Tx, phoneHmac: Buffer, now: Date): Promise<number | null> {
  const [row] = await tx
    .select({ lockedUntil: otpLockouts.lockedUntil })
    .from(otpLockouts)
    .where(eq(otpLockouts.phoneHmac, phoneHmac))
    .limit(1);
  const left = row ? row.lockedUntil.getTime() - now.getTime() : 0;
  return left > 0 ? seconds(left) : null;
}

export interface SendInput {
  phone: string;
  purpose: OtpPurpose;
  channel: OtpChannel;
  deviceId: string;
}

/**
 * POST /auth/otp/send (SH-BRD §4.2). The response is the same whether or not the number has an
 * account. A send that the provider fails still counts against the limits (SMS pumping).
 */
export async function sendOtp(
  deps: AppDeps,
  input: SendInput,
  ctx: { ip: string | null; auth: AuthContext | undefined },
) {
  const phoneHmac = deps.phoneHash(input.phone);

  if (input.purpose !== 'login') {
    if (!ctx.auth) throw errors.unauthorized();
    const [user] = await deps.db
      .select({ phoneHmac: users.phoneHmac })
      .from(users)
      .where(eq(users.id, ctx.auth.userId))
      .limit(1);
    if (!user) throw errors.unauthorized();
    const own = user.phoneHmac.equals(phoneHmac);
    if (input.purpose === 'phone_change' && own) throw errors.samePhone();
    if (input.purpose !== 'phone_change' && !own) throw errors.phoneMismatch();
  }

  await enforceLimit(
    deps.db,
    deps.clock,
    `otp_send:device:${deps.keyHash(input.deviceId)}`,
    AUTH_LIMITS.otpSendPerDevice,
  );
  return issueOtp(
    deps,
    {
      phone: input.phone,
      phoneHmac,
      purpose: input.purpose,
      channel: input.channel,
      installId: input.deviceId,
      deliver: true,
    },
    { ip: ctx.ip },
  );
}

/**
 * Records a send under the number's limits and lockout, then delivers the code if `deliver`.
 * The web deletion page passes `deliver: false` for a number with no account, so its answer and
 * limits are the same either way and no code goes out (website-setup.md §5). `inBackground` keeps that
 * true while the provider is slow or failing: only a number with an account has a send to wait for, so
 * the caller isn't told about it. A failure is still logged.
 */
export async function issueOtp(
  deps: AppDeps,
  input: {
    phone: string;
    phoneHmac: Buffer;
    purpose: OtpPurpose;
    channel: OtpChannel;
    installId: string | null;
    deliver: boolean;
    inBackground?: boolean;
  },
  ctx: { ip: string | null },
) {
  const now = deps.clock.now();
  const { phoneHmac } = input;
  if (ctx.ip) {
    await enforceLimit(
      deps.db,
      deps.clock,
      `otp_send:ip:${deps.keyHash(ctx.ip)}`,
      AUTH_LIMITS.otpSendPerIp,
    );
  }

  const id = randomUUID();
  // Listed test numbers get a fixed code (testing.md §6); config refuses them outside test adapters.
  const code = deps.config.otpTest?.numbers.has(input.phone)
    ? deps.config.otpTest.code
    : generateOtp();
  await deps.db.transaction(async (tx) => {
    await lockNumber(tx, phoneHmac);
    const locked = await lockRemaining(tx, phoneHmac, now);
    if (locked !== null) throw errors.otpLocked(locked);

    const dayStart = istDayStart(now);
    const windowStart = addMs(now, -OTP_POLICY.sendWindowMs);
    // Just after midnight the window reaches into yesterday, so read from whichever is earlier.
    const recent = await tx
      .select({ createdAt: otpRequests.createdAt })
      .from(otpRequests)
      .where(
        and(
          eq(otpRequests.phoneHmac, phoneHmac),
          gte(otpRequests.createdAt, windowStart < dayStart ? windowStart : dayStart),
        ),
      )
      .orderBy(desc(otpRequests.createdAt));
    const today = recent.filter((r) => r.createdAt >= dayStart);
    const inWindow = recent.filter((r) => r.createdAt > windowStart);

    const last = recent[0];
    if (last && now.getTime() - last.createdAt.getTime() < OTP_POLICY.resendAfterMs) {
      throw errors.otpResendTooSoon(
        seconds(last.createdAt.getTime() + OTP_POLICY.resendAfterMs - now.getTime()),
      );
    }
    if (today.length >= OTP_POLICY.sendsPerIstDay) {
      throw errors.otpDailyLimit(seconds(dayStart.getTime() + DAY_MS - now.getTime()));
    }
    if (inWindow.length >= OTP_POLICY.sendsPerWindow) {
      const oldest = inWindow[inWindow.length - 1]!;
      throw errors.otpRateLimited(
        seconds(oldest.createdAt.getTime() + OTP_POLICY.sendWindowMs - now.getTime()),
      );
    }
    if (input.channel === 'whatsapp' && inWindow.length < OTP_POLICY.whatsappAfterSends) {
      throw errors.whatsappNotYet();
    }

    await tx.insert(otpRequests).values({
      id,
      phoneHmac,
      purpose: input.purpose,
      channel: input.channel,
      codeHash: deps.otpHasher.hash(id, code),
      installId: input.installId,
      ip: ctx.ip,
      createdAt: now,
      expiresAt: addMs(now, OTP_POLICY.validityMs),
    });
  });

  const issued = {
    otpRequestId: id,
    channel: input.channel,
    expiresInSeconds: seconds(OTP_POLICY.validityMs),
    resendAfterSeconds: seconds(OTP_POLICY.resendAfterMs),
  };
  const deliver = async () => {
    try {
      await deps.otpSender.send({ phone: input.phone, code, channel: input.channel });
    } catch (err) {
      deps.logger.error(
        { code: 'otp_send_failed', channel: input.channel, ...errorFields(err) },
        'otp send failed',
      );
      return false;
    }
    deps.logger.info(
      { code: 'otp_sent', channel: input.channel, purpose: input.purpose },
      'otp sent',
    );
    return true;
  };
  if (!input.deliver) {
    deps.logger.info(
      { code: 'otp_withheld', channel: input.channel, purpose: input.purpose },
      'otp recorded, not sent: no account',
    );
  } else if (input.inBackground) {
    void deliver();
  } else if (!(await deliver())) {
    throw errors.otpSendFailed();
  }
  return issued;
}

/** The number's OTP lock time while it is still in force, else null. Read-only (admin A-02, A-04). */
export async function otpLockedUntil(db: DbOrTx, phoneHmac: Buffer, now: Date) {
  const [row] = await db
    .select({ lockedUntil: otpLockouts.lockedUntil })
    .from(otpLockouts)
    .where(and(eq(otpLockouts.phoneHmac, phoneHmac), gt(otpLockouts.lockedUntil, now)))
    .limit(1);
  return row?.lockedUntil ?? null;
}

/**
 * Support's "unlock OTP" (admin A-04; WS10 request R-2). Clears the number's lock and the wrong-code
 * count behind it: the count is a 15-minute sliding window over `otp_requests.attempts`, so
 * clearing the lock alone would let the next wrong code lock the number again. Takes the same
 * per-number lock as sending and checking codes.
 */
export async function clearOtpLockout(tx: Tx, phoneHmac: Buffer, now: Date) {
  await lockNumber(tx, phoneHmac);
  const since = new Date(now.getTime() - OTP_POLICY.wrongCodeWindowMs);
  await tx.delete(otpLockouts).where(eq(otpLockouts.phoneHmac, phoneHmac));
  await tx
    .update(otpRequests)
    .set({ attempts: 0 })
    .where(and(eq(otpRequests.phoneHmac, phoneHmac), gt(otpRequests.createdAt, since)));
}

/**
 * Checks a code inside the caller's transaction. A failure is returned, not thrown, so the caller
 * commits the attempt count (and any lock) before throwing it. On success the code is consumed.
 * Wrong codes count per number, across requests: a fresh code doesn't reset the count.
 */
export async function checkCode(
  deps: AppDeps,
  tx: Tx,
  input: {
    otpRequestId: string;
    phoneHmac: Buffer;
    purpose: OtpPurpose;
    code: string;
    /** The install that asked for the code; null for the web deletion page. */
    installId: string | null;
  },
): Promise<Outcome<OtpRow>> {
  const now = deps.clock.now();
  await lockNumber(tx, input.phoneHmac);
  const locked = await lockRemaining(tx, input.phoneHmac, now);
  if (locked !== null) return { ok: false, error: errors.otpLocked(locked) };

  const [row] = await tx
    .select()
    .from(otpRequests)
    .where(eq(otpRequests.id, input.otpRequestId))
    .for('update')
    .limit(1);
  const usable =
    row &&
    row.phoneHmac.equals(input.phoneHmac) &&
    row.purpose === input.purpose &&
    row.installId === input.installId &&
    !row.consumedAt &&
    row.expiresAt.getTime() > now.getTime();
  if (!usable) return { ok: false, error: errors.otpExpired() };

  // A newer code for the same number and purpose makes this one invalid.
  const [latest] = await tx
    .select({ id: otpRequests.id })
    .from(otpRequests)
    .where(and(eq(otpRequests.phoneHmac, input.phoneHmac), eq(otpRequests.purpose, input.purpose)))
    .orderBy(desc(otpRequests.createdAt))
    .limit(1);
  if (latest?.id !== row.id) return { ok: false, error: errors.otpExpired() };

  if (!deps.otpHasher.matches(row.id, input.code, row.codeHash)) {
    await tx
      .update(otpRequests)
      .set({ attempts: sql`${otpRequests.attempts} + 1` })
      .where(eq(otpRequests.id, row.id));
    const since = new Date(now.getTime() - OTP_POLICY.wrongCodeWindowMs);
    const [count] = await tx
      .select({ wrong: sql<number>`coalesce(sum(${otpRequests.attempts}), 0)::int` })
      .from(otpRequests)
      .where(
        and(
          eq(otpRequests.phoneHmac, input.phoneHmac),
          gt(otpRequests.createdAt, since),
          sql`${otpRequests.createdAt} > coalesce((select max(consumed_at) from otp_requests where phone_hmac = ${input.phoneHmac}), '-infinity'::timestamptz)`,
        ),
      );
    const wrong = count?.wrong ?? 0;
    if (wrong >= OTP_POLICY.wrongCodesToLock) {
      const lockedUntil = addMs(now, OTP_POLICY.lockMs);
      await tx
        .insert(otpLockouts)
        .values({ phoneHmac: input.phoneHmac, lockedUntil, createdAt: now })
        .onConflictDoUpdate({
          target: otpLockouts.phoneHmac,
          set: { lockedUntil, createdAt: now },
        });
      deps.logger.warn({ code: 'otp_locked' }, 'number locked after wrong codes');
      return { ok: false, error: errors.otpLocked(seconds(OTP_POLICY.lockMs)) };
    }
    return { ok: false, error: errors.otpInvalid(OTP_POLICY.wrongCodesToLock - wrong) };
  }

  await tx.update(otpRequests).set({ consumedAt: now }).where(eq(otpRequests.id, row.id));
  return { ok: true, value: row };
}
