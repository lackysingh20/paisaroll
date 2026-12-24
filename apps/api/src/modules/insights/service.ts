import {
  ReportCard as ReportCardSchema,
  type DayMap as DayMapSchema,
  type MoneyTypeCard as MoneyTypeCardSchema,
} from '@paisaroll/contracts';
import {
  addDays,
  dayBand,
  dayOfWeek,
  daysBetween,
  MONEY_TYPE_CONFIG,
  roundDivHalfUp,
  type CycleExpense,
  type CycleSpan,
  type LocalDate,
  type ReportCard,
} from '@paisaroll/engine';
import type { z } from 'zod';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { cycleAt, getTrackerRow, istToday, listCycles, requireTracker } from '../tracker';
import { cycleFacts, noSpendDaysIn, summaries, summaryFor, type CycleFacts } from './facts';

type MoneyTypeCardBody = z.infer<typeof MoneyTypeCardSchema>;
export type ReportCardBody = z.infer<typeof ReportCardSchema>;
type DayMapBody = z.infer<typeof DayMapSchema>;

/** Closed cycles in the money type's history (PRD §8.6: the last 6 months). */
const HISTORY_CYCLES = 6;

/**
 * The cycle a `?cycle=` names: the current one when it is left out, otherwise one listed in
 * GET /cycles (404 for any other date), with the cycle before it, if tracked.
 */
export async function cycleOfQuery(deps: AppDeps, userId: string, start: string | undefined) {
  const tracker = await requireTracker(deps.db, userId);
  const { cycles } = await listCycles(deps, deps.db, userId);
  const i = start === undefined ? 0 : cycles.findIndex((c) => c.start === start);
  if (i < 0) throw errors.notFound();
  const span = (c: { start: string; end: string }): CycleSpan => ({
    start: c.start as LocalDate,
    end: c.end as LocalDate,
  });
  const before = cycles[i + 1];
  return {
    tracker,
    span: span(cycles[i]!),
    before: before ? span(before) : null,
    today: istToday(deps.clock),
  };
}

/**
 * The engine's unlock (SH §12.7 step 1) says only "locked"; the card says what is still needed,
 * counted as the engine counts: expenses and days from the cycle start, or tracking start if later.
 */
export function moneyTypeCard(f: CycleFacts, trackingSince: LocalDate): MoneyTypeCardBody {
  if (f.moneyType.status === 'ready') {
    const { type, also, proof, inARow, soFar } = f.moneyType;
    return { status: 'ready', type, also, proof: { ...proof }, inARow, soFar };
  }
  const from = trackingSince > f.span.start ? trackingSince : f.span.start;
  const spends = f.expenses.filter((e) => e.on >= from && e.on <= f.asOf).length;
  return {
    status: 'locked',
    spendsNeeded: Math.max(0, MONEY_TYPE_CONFIG.minExpenses - spends),
    daysNeeded: Math.max(0, MONEY_TYPE_CONFIG.minDays - (daysBetween(from, f.asOf) + 1)),
  };
}

/** GET /insights/money-type: this cycle's type and the types closed cycles locked with. */
export async function moneyTypeNow(deps: AppDeps, userId: string) {
  const history = (await summaries(deps.db, userId))
    .filter((s) => s.moneyType !== null)
    .slice(0, HISTORY_CYCLES)
    .map((s) => ({ cycleStart: s.cycleStart, type: s.moneyType! }));
  const tracker = await getTrackerRow(deps.db, userId);
  if (!tracker) {
    // Nothing tracked yet, and the contract has no 404 here: all of it is still needed.
    const { minExpenses, minDays } = MONEY_TYPE_CONFIG;
    return {
      current: { status: 'locked' as const, spendsNeeded: minExpenses, daysNeeded: minDays },
      history,
    };
  }
  const today = istToday(deps.clock);
  const facts = await cycleFacts(deps.db, userId, tracker, cycleAt(tracker, today), today);
  return { current: moneyTypeCard(facts, tracker.trackingSince as LocalDate), history };
}

export function reportCardBody(r: ReportCard): ReportCardBody {
  if (r.status === 'building_baseline') return { status: r.status, cyclesLeft: r.cyclesLeft };
  return {
    status: 'ready',
    soFar: r.soFar,
    overall: r.overall,
    categories: r.categories.map((c) => ({
      category: c.category,
      grade: c.grade,
      spentPaise: c.spent,
    })),
    fixOne: r.fixOne,
  };
}

/**
 * GET /insights/report-card. A closed cycle shows the card it locked with on salary day (CL 63;
 * engine-spec §13.6 rule 6), stored by the cycle close as the contract's ReportCard; until the close
 * has run, the cycle is graded as it closed.
 */
export async function reportCardFor(deps: AppDeps, userId: string, start: string | undefined) {
  const { tracker, span, today } = await cycleOfQuery(deps, userId, start);
  if (today > span.end) {
    const locked = (await summaryFor(deps.db, userId, span.start))?.reportCard;
    if (locked) return ReportCardSchema.parse(locked);
  }
  return reportCardBody((await cycleFacts(deps.db, userId, tracker, span, today)).reportCard);
}

/** As `reportCardFor`, from facts already read: the locked card for a closed cycle, if stored. */
export async function lockedReportCard(
  deps: AppDeps,
  userId: string,
  f: CycleFacts,
  today: LocalDate,
): Promise<ReportCardBody> {
  if (today > f.span.end) {
    const locked = (await summaryFor(deps.db, userId, f.span.start))?.reportCard;
    if (locked) return ReportCardSchema.parse(locked);
  }
  return reportCardBody(f.reportCard);
}

/** GET /insights/daymap: a cell per day of the cycle, banded by the engine (SH §12.5; CL 74). */
export async function dayMapFor(
  deps: AppDeps,
  userId: string,
  start: string | undefined,
): Promise<DayMapBody> {
  const { tracker, span, before, today } = await cycleOfQuery(deps, userId, start);
  const f = await cycleFacts(deps.db, userId, tracker, span, today);
  const marks = new Set<string>(f.noSpendDays);
  const byDay = new Map<string, CycleExpense[]>();
  for (const e of f.expenses) byDay.set(e.on, [...(byDay.get(e.on) ?? []), e]);

  const days: DayMapBody['days'] = [];
  const sums = [0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (let d = span.start; d <= span.end; d = addDays(d, 1)) {
    const spent = byDay.get(d) ?? [];
    const spentPaise = spent.reduce((s, e) => s + e.amount, 0);
    const future = d > today;
    const noSpend = marks.has(d);
    days.push({
      date: d,
      band: dayBand(spent, f.dailyPlan, f.remaps, { noSpend, future }),
      spentPaise,
    });
    // PROPOSED: a weekday's average is over its days with data (a spend or a standing "No spend
    // today" mark). A day with nothing logged is unknown, not ₹0 (product rule 2; CL 33).
    if (!future && (spent.length > 0 || noSpend)) {
      sums[dayOfWeek(d)]! += spentPaise;
      counts[dayOfWeek(d)]! += 1;
    }
  }
  return {
    cycle: { start: span.start, end: span.end },
    days,
    weekdayAverages: sums.map((sum, weekday) => ({
      weekday,
      averagePaise: counts[weekday] ? roundDivHalfUp(sum, counts[weekday]!) : 0,
    })),
    noSpendDays: f.noSpendDays.length,
    noSpendDaysLastCycle: before ? (await noSpendDaysIn(deps.db, userId, before)).length : null,
    biggestDay: f.biggestDay,
  };
}
