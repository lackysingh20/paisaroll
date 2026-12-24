import { Bucket, type InsightsSummary as InsightsSummarySchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  addDays,
  attributeCycle,
  daysBetween,
  goalTip,
  INSIGHT_MIN_EXPENSES,
  roundDivHalfUp,
  type CycleSpan,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import { and, between, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { knownSalary } from '../assessment';
import { cycleTotals } from '../entries/store';
import { listGoals } from '../goals';
import { cycleFacts, noSpendDaysIn, type CycleFacts } from './facts';
import { body, mainPool, pickTiles, type PoolExtras } from './pool';
import { lockedMoneyType } from './monthly-read';
import { cycleOfQuery, lockedReportCard } from './service';

const { insightImpressions } = schema;
type SummaryBody = z.infer<typeof InsightsSummarySchema>;

/** Insights tracked as shown on a surface in a span, for cooldowns and no repeats. */
export async function impressionsIn(
  db: DbOrTx,
  userId: string,
  surface: 'home' | 'tile',
  span: { start: string; end: string },
) {
  const rows = await db
    .select({ key: insightImpressions.insight, on: insightImpressions.shownOn })
    .from(insightImpressions)
    .where(
      and(
        eq(insightImpressions.userId, userId),
        eq(insightImpressions.surface, surface),
        between(insightImpressions.shownOn, span.start, span.end),
      ),
    );
  return rows.map((r) => ({ key: r.key, on: r.on as LocalDate }));
}

export async function recordImpressions(
  db: DbOrTx,
  userId: string,
  surface: 'home' | 'tile',
  shownOn: LocalDate,
  keys: readonly string[],
) {
  if (keys.length === 0) return;
  await db
    .insert(insightImpressions)
    .values(keys.map((insight) => ({ userId, surface, shownOn, insight })))
    .onConflictDoNothing();
}

/** The oldest active custom goal: the one the goal tip and goal share speak about (PROPOSED). */
export async function firstCustomGoal(deps: AppDeps, userId: string) {
  const { goals } = await listGoals(deps, userId);
  return goals.find((g) => g.kind === 'custom' && g.status === 'active') ?? null;
}

export async function poolExtras(
  deps: AppDeps,
  userId: string,
  before: CycleSpan | null,
): Promise<PoolExtras> {
  const goal = await firstCustomGoal(deps, userId);
  return {
    salary: await knownSalary(deps.db, userId),
    noSpendLastCycle: before ? (await noSpendDaysIn(deps.db, userId, before)).length : null,
    goal: goal ? { name: goal.name, targetPaise: goal.targetPaise } : null,
  };
}

/**
 * The header's change against last cycle (PRD §8.2 row 1): spend so far against the cycle before
 * over the same number of days (PROPOSED); null in the first cycle or when last cycle had no spend.
 */
async function vsLastCycle(deps: AppDeps, userId: string, f: CycleFacts, before: CycleSpan | null) {
  if (!before) return null;
  const days = daysBetween(f.span.start, f.asOf);
  const end = addDays(before.start, days) < before.end ? addDays(before.start, days) : before.end;
  const last = await cycleTotals(deps.db, userId, { start: before.start, end }, f.remaps);
  if (last.spentPaise === 0) return null;
  return roundDivHalfUp((f.totals.spentPaise - last.spentPaise) * 10_000, last.spentPaise);
}

async function goalTipFor(deps: AppDeps, userId: string, f: CycleFacts, today: LocalDate) {
  if (today > f.span.end) return null;
  const goal = await firstCustomGoal(deps, userId);
  if (!goal) return null;
  const tip = goalTip({
    expenses: f.expenses,
    remaps: f.remaps,
    goal: { target: goal.targetPaise as Paise, saved: goal.savedPaise as Paise },
    monthlySaving: goal.monthlyTargetPaise as Paise,
    today,
  });
  return tip
    ? {
        goalId: goal.id,
        category: tip.category,
        typicalPaise: tip.typical,
        perMonthPaise: tip.perMonth,
        oldDate: tip.oldDate,
        newDate: tip.newDate,
      }
    : null;
}

/** GET /insights/summary: plan vs actual and the Insights view (PRD §8.2). */
export async function insightsSummary(
  deps: AppDeps,
  userId: string,
  start: string | undefined,
): Promise<SummaryBody> {
  const { tracker, span, before, today } = await cycleOfQuery(deps, userId, start);
  const f = await cycleFacts(deps.db, userId, tracker, span, today);
  const plan = f.plan;

  let tiles: SummaryBody['tiles'] = [];
  if (f.expenses.length >= INSIGHT_MIN_EXPENSES) {
    const shownLastCycle = before
      ? new Set((await impressionsIn(deps.db, userId, 'tile', before)).map((s) => s.key))
      : new Set<string>();
    const picked = pickTiles(mainPool(f, await poolExtras(deps, userId, before)), shownLastCycle);
    if (today <= span.end) {
      await recordImpressions(
        deps.db,
        userId,
        'tile',
        today,
        picked.map((c) => c.key),
      );
    }
    tiles = picked.map(body);
  }

  const roll = plan
    ? (() => {
        const available = plan.rollOpeningPaise + plan.rollContributionPaise;
        const d5 = attributeCycle({
          essentialsPlanned: plan.essentialsPaise as Paise,
          essentialsActual: (f.totals.spentPaise - f.totals.byBucket.lifestyle) as Paise,
          lifestylePlanned: plan.lifestylePaise as Paise,
          lifestyleActual: f.totals.byBucket.lifestyle,
          rollOpening: plan.rollOpeningPaise as Paise,
          rollContribution: plan.rollContributionPaise as Paise,
        });
        return {
          availablePaise: available,
          usedPaise: d5.rollDrawdown,
          leftPaise: available - d5.rollDrawdown,
          beyondRollPaise: d5.excess,
        };
      })()
    : null;

  return {
    cycle: { start: span.start, end: span.end },
    spentPaise: f.totals.spentPaise,
    incomePaise: f.totals.incomePaise,
    vsLastCycleBps: await vsLastCycle(deps, userId, f, before),
    buckets: Bucket.options.map((bucket) => ({
      bucket,
      plannedPaise: f.buckets?.[bucket] ?? null,
      actualPaise: f.totals.byBucket[bucket],
      health: f.health?.buckets[bucket] ?? 'unavailable',
    })),
    saved: {
      plannedPaise: plan ? plan.emergencyPaise + plan.investmentPaise : null,
      depositedPaise: f.deposits.net,
    },
    roll,
    moneyType: await lockedMoneyType(deps, userId, f, today, tracker.trackingSince as LocalDate),
    reportCard: await lockedReportCard(deps, userId, f, today),
    tiles,
    // Conflict-log 107 I1: "Add a few more spends" only while the 10-spend rule holds tiles back.
    tilesLocked: f.expenses.length < INSIGHT_MIN_EXPENSES,
    goalTip: await goalTipFor(deps, userId, f, today),
    usual: f.usual,
  };
}
