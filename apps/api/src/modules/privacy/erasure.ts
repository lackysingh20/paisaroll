import { schema } from '@paisaroll/db';
import { and, asc, eq, getTableName, gt, inArray, lte, or } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';
import { DAY_MS } from '../../core/clock';
import type { DbOrTx, Tx } from '../../core/db';
import type { JobDeps } from '../../core/deps';
import { errorFields } from '../../core/logger';
import { PRIVACY_POLICY } from '../../core/policy';
import { newReferralCode } from '../users/user-service';

const s = schema;

/**
 * Every table whose rows belong to one user, deleted at erasure (retention.md §3.2, §7.3), in an
 * order that satisfies the foreign keys between them. A guard test checks this list, `KEPT` and
 * `KEPT_UNLINKED` against every foreign key to `users` in the migrated database.
 */
const ERASED: readonly (readonly [PgTable, PgColumn])[] = [
  [s.monthlyPlans, s.monthlyPlans.userId],
  [s.assessments, s.assessments.userId],
  [s.financialProfiles, s.financialProfiles.userId],
  [s.entries, s.entries.userId],
  [s.goalDeposits, s.goalDeposits.userId],
  [s.goals, s.goals.userId],
  [s.bills, s.bills.userId],
  [s.statements, s.statements.userId],
  [s.trackerProfiles, s.trackerProfiles.userId],
  [s.balanceUpdates, s.balanceUpdates.userId],
  [s.syncEvents, s.syncEvents.userId],
  [s.noSpendDays, s.noSpendDays.userId],
  [s.categoryRemaps, s.categoryRemaps.userId],
  [s.streakFreezes, s.streakFreezes.userId],
  [s.userThemes, s.userThemes.userId],
  [s.coinLedger, s.coinLedger.userId],
  [s.streaks, s.streaks.userId],
  [s.streakDays, s.streakDays.userId],
  [s.userBadges, s.userBadges.userId],
  [s.weeklyCheckins, s.weeklyCheckins.userId],
  [s.monthlySummaries, s.monthlySummaries.userId],
  [s.notificationPrefs, s.notificationPrefs.userId],
  [s.notifications, s.notifications.userId],
  [s.insightImpressions, s.insightImpressions.userId],
  [s.userMoments, s.userMoments.userId],
  [s.sessions, s.sessions.userId],
  [s.devices, s.devices.userId],
  [s.entitlements, s.entitlements.userId],
];

/** Kept for their periods (retention.md §3.1). Their links point at the pseudonymised row. */
export const KEPT = ['consents', 'referrals'] as const;
/** Kept, and linked by id only (no foreign key). */
export const KEPT_UNLINKED = ['audit_log', 'privacy_requests'] as const;
export const ERASED_TABLES = ERASED.map(([table]) => getTableName(table));

/** How many due requests one run takes; the rest wait for the next hourly run. */
const BATCH = 100;

export interface ErasureResult {
  erased: number;
  failed: number;
}

/**
 * The `privacy-requests` job (retention.md §7.3): erases every account whose deletion is due, one
 * transaction per account. A failure leaves that account for the next run; the others go on.
 */
export async function eraseDueAccounts(deps: JobDeps): Promise<ErasureResult> {
  const now = deps.clock.now();
  const due = await deps.db
    .select({ id: s.privacyRequests.id, userId: s.privacyRequests.userId })
    .from(s.privacyRequests)
    .where(
      and(
        eq(s.privacyRequests.kind, 'delete'),
        eq(s.privacyRequests.status, 'scheduled'),
        lte(s.privacyRequests.dueAt, now),
      ),
    )
    .orderBy(asc(s.privacyRequests.dueAt))
    .limit(BATCH);

  const result: ErasureResult = { erased: 0, failed: 0 };
  for (const request of due) {
    try {
      const done = await deps.db.transaction((tx) => eraseOne(deps, tx, request, now));
      if (done) result.erased++;
    } catch (err) {
      result.failed++;
      deps.logger.error(
        { code: 'privacy_deletion_failed', privacy_request_id: request.id, ...errorFields(err) },
        'account erasure failed; retried next run',
      );
    }
  }
  return result;
}

async function eraseOne(
  deps: JobDeps,
  tx: Tx,
  request: { id: string; userId: string },
  now: Date,
): Promise<boolean> {
  // Same lock order as deletion start and cancel (user, then request). Another run holding the
  // user skips it.
  const [user] = await tx
    .select()
    .from(s.users)
    .where(eq(s.users.id, request.userId))
    .for('update', { skipLocked: true })
    .limit(1);
  if (!user) return false;
  const [current] = await tx
    .select({ status: s.privacyRequests.status, dueAt: s.privacyRequests.dueAt })
    .from(s.privacyRequests)
    .where(eq(s.privacyRequests.id, request.id))
    .for('update')
    .limit(1);
  // Cancelled ("Keep my account") or finished since the list was read.
  if (current?.status !== 'scheduled' || current.dueAt > now) return false;

  await writeFraudMarkers(deps, tx, user.id, user.phoneHmac, now);

  // A referral row stays (retention.md §3.2); only its link to a deleted coin entry goes.
  const ownCoins = tx
    .select({ id: s.coinLedger.id })
    .from(s.coinLedger)
    .where(eq(s.coinLedger.userId, user.id));
  await tx
    .update(s.referrals)
    .set({ coinEntryId: null })
    .where(inArray(s.referrals.coinEntryId, ownCoins));
  for (const [table, userId] of ERASED) {
    await tx.delete(table).where(eq(userId, user.id));
  }

  await tx
    .update(s.users)
    .set({
      name: null,
      email: null,
      phoneEnc: deps.phoneCipher.encrypt(randomUUID()),
      // Frees the number for a new sign-up (prd-v1.md PQ-51).
      phoneHmac: deps.phoneHash(randomUUID()),
      referralCode: await newReferralCode(tx),
      referredBy: null,
      status: 'deleted',
      deletedAt: now,
      updatedAt: now,
    })
    .where(eq(s.users.id, user.id));
  await tx
    .update(s.privacyRequests)
    .set({ status: 'completed', completedAt: now })
    .where(eq(s.privacyRequests.id, request.id));
  await tx.insert(s.auditLog).values({
    at: now,
    actorType: 'system',
    actor: 'privacy-requests',
    action: 'privacy.deletion_completed',
    targetUserId: user.id,
    details: { privacyRequestId: request.id },
  });
  deps.logger.info(
    { code: 'privacy_deletion_completed', user_id: user.id, privacy_request_id: request.id },
    'account erased',
  );
  return true;
}

/**
 * Keyed hashes of the number and every install the account used, kept 12 months so a number or
 * device that comes back earns no referral reward (retention.md §7.3, PROPOSED). Written before
 * `phone_hmac` is replaced. The phone marker is the number's `phone_hmac` itself.
 */
async function writeFraudMarkers(
  deps: JobDeps,
  tx: Tx,
  userId: string,
  phoneHmac: Buffer,
  now: Date,
) {
  const expiresAt = new Date(now.getTime() + PRIVACY_POLICY.fraudMarkerDays * DAY_MS);
  const installs = await tx
    .selectDistinct({ installId: s.devices.installId })
    .from(s.devices)
    .where(eq(s.devices.userId, userId));
  await tx.insert(s.fraudMarkers).values([
    { kind: 'phone', markerHmac: phoneHmac, createdAt: now, expiresAt },
    ...installs.map((d) => ({
      kind: 'install' as const,
      markerHmac: deps.markerHash(d.installId),
      createdAt: now,
      expiresAt,
    })),
  ]);
}

/**
 * For WS6's referral checks: whether a number (its `phone_hmac`) or an install (its marker hash)
 * belonged to an account erased in the last 12 months.
 */
export async function hasFraudMarker(
  db: DbOrTx,
  input: { phoneHmac: Buffer; installMarker: Buffer },
  now: Date,
): Promise<boolean> {
  const [row] = await db
    .select({ id: s.fraudMarkers.id })
    .from(s.fraudMarkers)
    .where(
      and(
        gt(s.fraudMarkers.expiresAt, now),
        or(
          and(eq(s.fraudMarkers.kind, 'phone'), eq(s.fraudMarkers.markerHmac, input.phoneHmac)),
          and(
            eq(s.fraudMarkers.kind, 'install'),
            eq(s.fraudMarkers.markerHmac, input.installMarker),
          ),
        ),
      ),
    )
    .limit(1);
  return !!row;
}
