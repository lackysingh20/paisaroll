import { schema } from '@paisaroll/db';
import { isNotNull, and, lt, or } from 'drizzle-orm';
import type { AppDeps } from '../../core/deps';
import { RETENTION_POLICY } from '../../core/policy';

const { otpRequests, otpLockouts, rateLimits, sessions } = schema;

export interface PurgeResult {
  otpRequests: number;
  sessions: number;
  otpLockouts: number;
  rateLimits: number;
}

/**
 * Deletes expired security rows (retention.md §3.1; PROPOSED periods in core/policy.ts): OTP
 * requests after 30 days, sessions 30 days after they expired or were revoked, lockouts and
 * rate-limit windows a day after they ended. None of these rows is referenced by another table.
 */
export async function purgeExpired(deps: Pick<AppDeps, 'db' | 'clock'>): Promise<PurgeResult> {
  const now = deps.clock.now().getTime();
  const before = (ms: number) => new Date(now - ms);
  const p = RETENTION_POLICY;
  const sessionCutoff = before(p.sessionsAfterEndMs);
  const otp = await deps.db
    .delete(otpRequests)
    .where(lt(otpRequests.createdAt, before(p.otpRequestsMs)))
    .returning({ id: otpRequests.id });
  const sess = await deps.db
    .delete(sessions)
    .where(
      or(
        lt(sessions.expiresAt, sessionCutoff),
        and(isNotNull(sessions.revokedAt), lt(sessions.revokedAt, sessionCutoff)),
      ),
    )
    .returning({ id: sessions.id });
  const locks = await deps.db
    .delete(otpLockouts)
    .where(lt(otpLockouts.lockedUntil, before(p.otpLockoutsAfterEndMs)))
    .returning({ phoneHmac: otpLockouts.phoneHmac });
  // A window that started before this has ended at least `rateLimitsAfterEndMs` ago.
  const limits = await deps.db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, before(p.longestRateWindowMs + p.rateLimitsAfterEndMs)))
    .returning({ key: rateLimits.key });
  return {
    otpRequests: otp.length,
    sessions: sess.length,
    otpLockouts: locks.length,
    rateLimits: limits.length,
  };
}
