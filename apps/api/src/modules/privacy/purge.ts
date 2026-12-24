import { schema } from '@paisaroll/db';
import { isNotNull, and, eq, inArray, lt, lte, or, sql } from 'drizzle-orm';
import type { AppDeps } from '../../core/deps';
import { RETENTION_POLICY } from '../../core/policy';

const {
  auditLog,
  consents,
  devices,
  fraudMarkers,
  otpRequests,
  otpLockouts,
  privacyRequests,
  rateLimits,
  sessions,
  staffUsers,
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
 * Only the counts come back: a backlog of millions of rows has to fit in the job's 512 MB.
 */
export async function purgeExpired(deps: Pick<AppDeps, 'db' | 'clock'>): Promise<PurgeResult> {
  const now = deps.clock.now().getTime();
  const before = (ms: number) => new Date(now - ms);
  const p = RETENTION_POLICY;
  const sessionCutoff = before(p.sessionsAfterEndMs);
  const otp = await deps.db
    .delete(otpRequests)
    .where(lt(otpRequests.createdAt, before(p.otpRequestsMs)));
  const sess = await deps.db
    .delete(sessions)
    .where(
      or(
        lt(sessions.expiresAt, sessionCutoff),
        and(isNotNull(sessions.revokedAt), lt(sessions.revokedAt, sessionCutoff)),
      ),
    );
  const locks = await deps.db
    .delete(otpLockouts)
    .where(lt(otpLockouts.lockedUntil, before(p.otpLockoutsAfterEndMs)));
  // A window that started before this has ended at least `rateLimitsAfterEndMs` ago.
  const limits = await deps.db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, before(p.longestRateWindowMs + p.rateLimitsAfterEndMs)));
  return {
    otpRequests: otp.rowCount ?? 0,
    sessions: sess.rowCount ?? 0,
    otpLockouts: locks.rowCount ?? 0,
    rateLimits: limits.rowCount ?? 0,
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
 * 3 years, and a deleted account's consents 3 years after the deletion. Only the counts come back,
 * as in `purgeExpired`.
 */
export async function purgeKeptRecords(
  deps: Pick<AppDeps, 'db' | 'clock'>,
): Promise<KeptRecordsResult> {
  const now = deps.clock.now().getTime();
  const before = (ms: number) => new Date(now - ms);
  const p = RETENTION_POLICY;
  const dev = await deps.db
    .delete(devices)
    .where(and(eq(devices.active, false), lt(devices.lastSeenAt, before(p.inactiveDevicesMs))));
  const hooks = await deps.db
    .delete(webhookEvents)
    .where(lt(webhookEvents.receivedAt, before(p.webhookEventsMs)));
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
    );
  const audit = await deps.db.delete(auditLog).where(lt(auditLog.at, before(p.auditLogMs)));
  const erasedLongAgo = deps.db
    .select({ id: users.id })
    .from(users)
    .where(
      and(eq(users.status, 'deleted'), lt(users.deletedAt, before(p.consentsAfterDeletionMs))),
    );
  // The ledger is append-only (P2, migration 0007): only the purge role may delete from it.
  const cons = await deps.db.transaction(async (tx) => {
    await tx.execute(sql`set local role paisaroll_consent_purge`);
    return tx.delete(consents).where(inArray(consents.userId, erasedLongAgo));
  });
  return {
    devices: dev.rowCount ?? 0,
    webhookEvents: hooks.rowCount ?? 0,
    privacyRequests: requests.rowCount ?? 0,
    auditLog: audit.rowCount ?? 0,
    consents: cons.rowCount ?? 0,
  };
}

/**
 * Deletes staff rows switched off more than 3 years ago (retention.md §3.1, PROPOSED). Until then
 * audit entries, which name staff by id, can still be matched to a person.
 */
export async function purgeLeftStaff(deps: Pick<AppDeps, 'db' | 'clock'>): Promise<number> {
  const cutoff = new Date(deps.clock.now().getTime() - RETENTION_POLICY.staffAfterLeavingMs);
  const res = await deps.db
    .delete(staffUsers)
    .where(and(eq(staffUsers.active, false), lt(staffUsers.deactivatedAt, cutoff)));
  return res.rowCount ?? 0;
}

/**
 * Deletes the hashes of erased accounts' numbers and installs once their 12 months are up
 * (retention.md §7.3). `hasFraudMarker` stops reading them at the same moment.
 */
export async function purgeFraudMarkers(deps: Pick<AppDeps, 'db' | 'clock'>): Promise<number> {
  const res = await deps.db
    .delete(fraudMarkers)
    .where(lte(fraudMarkers.expiresAt, deps.clock.now()));
  return res.rowCount ?? 0;
}
