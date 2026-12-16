import type { Insight as InsightSchema } from '@paisaroll/contracts';
import {
  addDays,
  daysBetween,
  INSIGHT_MIN_EXPENSES,
  roundDivHalfUp,
  type LocalDate,
} from '@paisaroll/engine';
import type { z } from 'zod';
import type { AppDeps } from '../../core/deps';
import { INSIGHT_POLICY } from '../../core/policy';
import { unpaidBillsList } from '../bills';
import { listGoals } from '../goals';
import { streakNow } from '../streaks';
import { cycleAt, getTrackerRow, istToday, lockUser, type TrackerRow } from '../tracker';
import { cycleFacts, type CycleFacts } from './facts';
import { body, homePool, pickToday, type Candidate } from './pool';
import { cycleOfQuery } from './service';
import { impressionsIn, poolExtras, recordImpressions } from './summary';

type InsightBody = z.infer<typeof InsightSchema>;

/**
 * The early pool before 10 spends (PRD §8.11 rule 2, Proposed), in the PRD's order: each is shown
 * only when it has something true to say. No strengths: the order and the cooldown rotate them.
 */
async function earlyPool(
  deps: AppDeps,
  userId: string,
  tracker: TrackerRow,
  f: CycleFacts,
  today: LocalDate,
): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const add = (key: Candidate['key'], values: InsightBody['values'], filter = null) =>
    out.push({ key, values, filter, strength: 0, good: false });
  const cycle = cycleAt(tracker, today);

  add('days_to_salary', { n: daysBetween(today, cycle.nextSalary) });

  const streak = await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    return streakNow(tx, deps, userId);
  });
  if (streak.current > 0) add('streak_progress', { n: streak.current });

  if (f.plan) {
    const p = f.plan;
    const left =
      p.lifestylePaise + p.rollOpeningPaise + p.rollContributionPaise - f.totals.byBucket.lifestyle;
    const rollLeft = Math.min(p.rollOpeningPaise + p.rollContributionPaise, left);
    if (rollLeft > 0) add('roll_left', { leftPaise: rollLeft });
  }

  const [bill] = await unpaidBillsList(deps.db, userId, today, cycle.nextSalary);
  if (bill) {
    add('next_bill', { name: bill.name, amountPaise: bill.amountPaise, date: bill.dueDate });
  }

  const { goals } = await listGoals(deps, userId);
  const pct = (g: (typeof goals)[number]) => roundDivHalfUp(g.savedPaise * 100, g.targetPaise);
  const custom = goals.find((g) => g.kind === 'custom' && g.status === 'active');
  if (custom) add('goal_progress', { name: custom.name, pct: pct(custom) });
  const emergency = goals.find((g) => g.kind === 'emergency' && g.status === 'active');
  if (emergency) add('emergency_progress', { pct: pct(emergency) });
  return out;
}

/**
 * GET /insights/today: one micro-insight a day for Home (PRD §8.11 rule 3). The early pool until the
 * cycle has 10 spends, then the main pool and the goal share. Null before tracking starts, or when
 * nothing is left to say.
 */
export async function todayInsight(deps: AppDeps, userId: string) {
  const today = istToday(deps.clock);
  const tracker = await getTrackerRow(deps.db, userId);
  if (!tracker) return { day: today, insight: null };
  const { span, before } = await cycleOfQuery(deps, userId, undefined);
  const f = await cycleFacts(deps.db, userId, tracker, span, today);
  const pool =
    f.expenses.length >= INSIGHT_MIN_EXPENSES
      ? homePool(f, await poolExtras(deps, userId, before))
      : await earlyPool(deps, userId, tracker, f, today);
  const shown = await impressionsIn(deps.db, userId, 'home', {
    start: addDays(today, -INSIGHT_POLICY.cooldownDays),
    end: today,
  });
  const pick = pickToday(pool, shown, today);
  if (pick) await recordImpressions(deps.db, userId, 'home', today, [pick.key]);
  return { day: today, insight: pick ? body(pick) : null };
}
