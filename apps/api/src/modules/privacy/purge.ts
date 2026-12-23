import { schema } from '@paisaroll/db';
import { isNotNull, and, eq, inArray, lt, or } from 'drizzle-orm';
import type { AppDeps } from '../../core/deps';
import { RETENTION_POLICY } from '../../core/policy';

const {
  auditLog,
  consents,
  devices,
  otpRequests,
  otpLockouts,
  privacyRequests,
  rateLimits,
  sessions,
  users,
  webhookEvents,
} = schema;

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

export interface KeptRecordsResult {
  devices: number;
  webhookEvents: number;
  privacyRequests: number;
  auditLog: number;
  consents: number;
}

/**
 * Deletes rows kept past their use (retention.md §3.1; PROPOSED periods in core/policy.ts):
 * devices switched off and unseen for 90 days (their sessions go with them), webhook events after
 * 90 days, export requests after 1 year and deletion requests after 3 years, audit rows after
 * 3 years, and a deleted account's consents 3 years after the deletion.
 */
export async function purgeKeptRecords(
  deps: Pick<AppDeps, 'db' | 'clock'>,
): Promise<KeptRecordsResult> {
  const now = deps.clock.now().getTime();
  const before = (ms: number) => new Date(now - ms);
  const p = RETENTION_POLICY;
  const dev = await deps.db
    .delete(devices)
    .where(and(eq(devices.active, false), lt(devices.lastSeenAt, before(p.inactiveDevicesMs))))
    .returning({ id: devices.id });
  const hooks = await deps.db
    .delete(webhookEvents)
    .where(lt(webhookEvents.receivedAt, before(p.webhookEventsMs)))
    .returning({ id: webhookEvents.eventId });
  const requests = await deps.db
    .delete(privacyRequests)
    .where(
      or(
        and(
          eq(privacyRequests.kind, 'export'),
          lt(privacyRequests.requestedAt, before(p.exportRequestsMs)),
        ),
        and(
          eq(privacyRequests.kind, 'delete'),
          lt(privacyRequests.requestedAt, before(p.deletionRequestsMs)),
        ),
      ),
    )
    .returning({ id: privacyRequests.id });
  const audit = await deps.db
    .delete(auditLog)
    .where(lt(auditLog.at, before(p.auditLogMs)))
    .returning({ id: auditLog.id });
  const erasedLongAgo = deps.db
    .select({ id: users.id })
    .from(users)
    .where(
      and(eq(users.status, 'deleted'), lt(users.deletedAt, before(p.consentsAfterDeletionMs))),
    );
  const cons = await deps.db
    .delete(consents)
    .where(inArray(consents.userId, erasedLongAgo))
    .returning({ id: consents.id });
  return {
    devices: dev.length,
    webhookEvents: hooks.length,
    privacyRequests: requests.length,
    auditLog: audit.length,
    consents: cons.length,
  };
}
