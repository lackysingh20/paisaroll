import { schema } from '@paisaroll/db';
import { cycleOf, type LocalDate } from '@paisaroll/engine';
import { and, asc, eq, gte, lte, or } from 'drizzle-orm';
import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { cycleFacts } from '../insights/facts';
import { reattributeClosedPlan } from '../plan';
import { balanceNow, getTrackerRow, istToday, type TrackerRow } from '../tracker';
import { creditSalary } from './service';

const { monthlySummaries, trackerProfiles } = schema;

/**
 * Entries accepted for the cycle that just closed (`late_closed`, CL 63; engine-spec §11.7 rules
 * 3–5, §13.7 rule 5; T-16), called by every route that writes one after it is applied, in the same
 * transaction. For each closed cycle a date falls in, the stored monthly read is marked "Updated
 * with late entries" and its actuals and Roll carried are worked out again; the closed plan's D5
 * and the next cycle's opening Roll follow (G27, PROPOSED). The money type, report card, identity
 * and cycle coins stay as they were on salary day. A salary credit skipped at 00:05 is checked
 * again (rule 5, last bullet), as a late expense may have been logged in the 5 days before.
 */
export async function applyLateEntries(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  dates: readonly string[],
) {
  if (dates.length === 0) return;
  const tracker = await getTrackerRow(tx, userId);
  if (!tracker) return;
  const today = istToday(deps.clock);
  await recheckSalaryCredit(tx, deps, tracker, today);
  const touched = await tx
    .select()
    .from(monthlySummaries)
    .where(
      and(
        eq(monthlySummaries.userId, userId),
        or(
          ...[...new Set(dates)].map((d) =>
            and(lte(monthlySummaries.cycleStart, d), gte(monthlySummaries.cycleEnd, d)),
          ),
        ),
      ),
    )
    .orderBy(asc(monthlySummaries.cycleStart));
  for (const s of touched) {
    const facts = await cycleFacts(
      tx,
      userId,
      tracker,
      { start: s.cycleStart as LocalDate, end: s.cycleEnd as LocalDate },
      today,
    );
    const rollClosing = await reattributeClosedPlan(tx, userId, s.cycleStart, {
      spentPaise: facts.totals.spentPaise,
      lifestylePaise: facts.totals.byBucket.lifestyle,
    });
    await tx
      .update(monthlySummaries)
      .set({
        updatedWithLateEntries: true,
        spentPaise: facts.totals.spentPaise,
        incomePaise: facts.totals.incomePaise,
        actuals: { byCategory: facts.totals.byCategory, byBucket: facts.totals.byBucket },
        rollCarriedPaise: rollClosing ?? s.rollCarriedPaise,
        updatedAt: deps.clock.now(),
      })
      .where(eq(monthlySummaries.id, s.id));
  }
}

/**
 * Engine-spec §11.7 rule 5, last bullet (PROPOSED (engine) G27): the current cycle's salary day
 * is checked again with what has been logged by now. When the credit is now due it is recorded as
 * the 00:05 job would have (same entry id, so never twice), and the stored "salary not credited"
 * mark is cleared unless another salary day is still skipped.
 */
async function recheckSalaryCredit(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  tracker: TrackerRow,
  today: LocalDate,
) {
  if (tracker.outdatedReason !== 'salary_not_credited') return;
  const salaryDate = cycleOf(today, tracker.salaryDay).start;
  const outcome = await creditSalary(tx, deps, tracker, salaryDate);
  if (outcome !== 'credited') return;
  const { skipped } = await balanceNow(tx, deps, tracker, today);
  if (skipped.length > 0) return;
  await tx
    .update(trackerProfiles)
    .set({ outdatedReason: null })
    .where(eq(trackerProfiles.userId, tracker.userId));
}
