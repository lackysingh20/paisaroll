import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { and, eq, gte, lte } from 'drizzle-orm';
import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { cycleFacts } from '../insights/facts';
import { reattributeClosedPlan } from '../plan';
import { getTrackerRow, istToday } from '../tracker';

const { monthlySummaries } = schema;

/**
 * Entries accepted for the cycle that just closed (`late_closed`, CL 63; engine-spec §11.7 rules
 * 3–5, §13.7 rule 5; T-16), called by every route that writes one after it is applied, in the same
 * transaction. For each closed cycle a date falls in, the stored monthly read is marked "Updated
 * with late entries" and its actuals and Roll carried are worked out again; the closed plan's D5
 * and the next cycle's opening Roll follow (G27, PROPOSED). The money type, report card, identity
 * and cycle coins stay as they were on salary day.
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
  const done = new Set<string>();
  for (const d of dates) {
    const [s] = await tx
      .select()
      .from(monthlySummaries)
      .where(
        and(
          eq(monthlySummaries.userId, userId),
          lte(monthlySummaries.cycleStart, d),
          gte(monthlySummaries.cycleEnd, d),
        ),
      )
      .limit(1);
    if (!s || done.has(s.id)) continue;
    done.add(s.id);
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
