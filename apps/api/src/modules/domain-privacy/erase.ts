import { schema } from '@paisaroll/db';
import { eq, getTableName, inArray } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Tx } from '../../core/db';

const s = schema;

/**
 * Every WS6 table whose rows belong to one user, deleted at erasure (retention.md §3.2, §7.3), in
 * an order that satisfies the foreign keys between them. Goal milestones and bill months go with
 * their goal or bill (`on delete cascade`). `referrals` is kept (§3.2).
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
];

export const DOMAIN_ERASED_TABLES = ERASED.map(([table]) => getTableName(table));

/**
 * WS6's part of the erasure run (retention.md §7.3), inside the caller's transaction. Deletes the
 * user's rows in every WS6 table; the internal score goes with its assessment row. A referral row
 * stays on both sides, pointing at the pseudonymised `users` row; only its link to one of this
 * user's coin entries is nulled, so the other side keeps its history and coins (§3.2). Idempotent:
 * a second run finds nothing to do.
 */
export async function eraseUserDomainData(tx: Tx, userId: string): Promise<void> {
  const ownCoins = tx
    .select({ id: s.coinLedger.id })
    .from(s.coinLedger)
    .where(eq(s.coinLedger.userId, userId));
  await tx
    .update(s.referrals)
    .set({ coinEntryId: null })
    .where(inArray(s.referrals.coinEntryId, ownCoins));
  for (const [table, column] of ERASED) {
    await tx.delete(table).where(eq(column, userId));
  }
}
