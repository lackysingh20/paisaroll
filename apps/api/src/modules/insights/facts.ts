import { schema } from '@paisaroll/db';
import {
  addDays,
  bucketHealth,
  bucketPlan,
  cycleOf,
  CATEGORY_IDS,
  dailyPlanOf,
  GRADE_CONFIG,
  moneyType,
  reportCard,
  roundDivHalfUp,
  samePoint,
  type AssessmentResult,
  type BucketHealthResult,
  type CategoryId,
  type CycleExpense,
  type CycleSpan,
  type LocalDate,
  type MoneyTypeKey,
  type Paise,
  type PastCycle,
  type QuizAnswers,
} from '@paisaroll/engine';
import { and, between, desc, eq, isNull, lt } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';
import { cycleTotals, type CycleTotals } from '../entries/store';
import { remapsForCycle, type Remaps } from '../categories';
import { planRowForCycle, type PlanRow } from '../plan';
import type { TrackerRow } from '../tracker';

const { entries, noSpendDays, goalDeposits, assessments, financialProfiles } = schema;
const { monthlySummaries } = schema;

/** Phone-made entries carry the time the money was spent; statement and server rows don't. */
const TIMED_SOURCES = new Set(['manual', 'voice', 'text']);
/** Earlier full cycles read for "usual" (3, CL 32). */
const PAST_CYCLES = 3;

function istHour(at: Date): number {
  return new Date(at.getTime() + 5.5 * 3_600_000).getUTCHours();
}

/** A cycle's live expenses by entry date, in the engine's shape. */
export async function cycleExpenses(
  db: DbOrTx,
  userId: string,
  span: CycleSpan,
): Promise<CycleExpense[]> {
  const rows = await db
    .select({
      amountPaise: entries.amountPaise,
      entryDate: entries.entryDate,
      category: entries.category,
      source: entries.source,
      occurredAtCorrected: entries.occurredAtCorrected,
    })
    .from(entries)
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.deleted, false),
        eq(entries.type, 'expense'),
        between(entries.entryDate, span.start, span.end),
      ),
    );
  return rows.map((r) => ({
    amount: r.amountPaise as Paise,
    on: r.entryDate as LocalDate,
    category: r.category as CategoryId,
    ...(TIMED_SOURCES.has(r.source) ? { hour: istHour(r.occurredAtCorrected) } : {}),
  }));
}

/**
 * Earlier full cycles, oldest first: cycles tracked from their first day (the engine's `PastCycle`).
 * A short first cycle (joined mid-cycle) doesn't count (PQ-45, Proposed; GR-1a); a setup on a
 * salary day makes that first cycle full (GR-1).
 */
function pastFullCycles(
  tracker: Pick<TrackerRow, 'salaryDay' | 'trackingSince'>,
  cycle: CycleSpan,
): CycleSpan[] {
  const spans: CycleSpan[] = [];
  let start = cycle.start;
  while (spans.length < PAST_CYCLES) {
    const prev = cycleOf(addDays(start, -1), tracker.salaryDay);
    if (prev.start < tracker.trackingSince) break;
    spans.unshift(prev);
    start = prev.start;
  }
  return spans;
}

/** "No spend today" marks still standing in a span (a later spend cancels one, CL 70). */
export async function noSpendDaysIn(db: DbOrTx, userId: string, span: CycleSpan) {
  const rows = await db
    .select({ day: noSpendDays.day })
    .from(noSpendDays)
    .where(
      and(
        eq(noSpendDays.userId, userId),
        between(noSpendDays.day, span.start, span.end),
        isNull(noSpendDays.cancelledAt),
      ),
    );
  return rows.map((r) => r.day as LocalDate);
}

/** Goal deposits in a span (R5, R7): the net amount and the days money went in. */
export async function depositsIn(db: DbOrTx, userId: string, span: CycleSpan) {
  const rows = await db
    .select({ amount: goalDeposits.amountPaise, on: goalDeposits.depositDate })
    .from(goalDeposits)
    .where(
      and(eq(goalDeposits.userId, userId), between(goalDeposits.depositDate, span.start, span.end)),
    );
  return {
    net: rows.reduce((s, r) => s + r.amount, 0),
    dates: [...new Set(rows.filter((r) => r.amount > 0).map((r) => r.on as LocalDate))].sort(),
  };
}

/** The assessment a cycle's plan was made from, with its answers, for the bucket plan. */
async function planBasis(db: DbOrTx, plan: PlanRow) {
  const [row] = await db
    .select({ result: assessments.result, answers: financialProfiles.answers })
    .from(assessments)
    .innerJoin(financialProfiles, eq(financialProfiles.id, assessments.profileId))
    .where(eq(assessments.id, plan.assessmentId))
    .limit(1);
  return row
    ? {
        result: row.result as unknown as AssessmentResult,
        answers: row.answers as unknown as QuizAnswers,
      }
    : null;
}

/** Money types of earlier closed cycles, oldest first (engine-spec §13.5 step 4). */
async function previousTypes(db: DbOrTx, userId: string, before: LocalDate) {
  const rows = await db
    .select({ type: monthlySummaries.moneyType })
    .from(monthlySummaries)
    .where(and(eq(monthlySummaries.userId, userId), lt(monthlySummaries.cycleStart, before)))
    .orderBy(desc(monthlySummaries.cycleStart))
    .limit(2);
  return rows
    .reverse()
    .map((r) => r.type)
    .filter((t): t is MoneyTypeKey => t !== null);
}

/** The plan by bucket, and each bucket's health; null without a plan. */
export async function bucketsOf(
  db: DbOrTx,
  plan: PlanRow | null,
  totals: CycleTotals,
  deposited: number,
) {
  const basis = plan ? await planBasis(db, plan) : null;
  const buckets = basis ? bucketPlan(basis.answers, basis.result.plan) : null;
  const health =
    plan && buckets
      ? bucketHealth({
          plan: buckets,
          actual: totals.byBucket,
          rollAvailable: (plan.rollOpeningPaise + plan.rollContributionPaise) as Paise,
          saving: {
            planned: (plan.emergencyPaise + plan.investmentPaise) as Paise,
            deposited: deposited as Paise,
          },
        })
      : null;
  return { buckets, health };
}

export interface CycleFacts {
  span: CycleSpan;
  asOf: LocalDate;
  remaps: Remaps;
  totals: CycleTotals;
  expenses: CycleExpense[];
  plan: PlanRow | null;
  /** The plan by bucket; null without a plan. A bucket answered "Not sure" is null. */
  buckets: ReturnType<typeof bucketPlan> | null;
  /** Earlier full cycles, oldest first (up to 3). */
  previous: PastCycle[];
  /** R10: (Daily needs + Lifestyle plan) ÷ days in the cycle; null without a plan or with "Not sure". */
  dailyPlan: Paise | null;
  health: BucketHealthResult | null;
  deposits: Awaited<ReturnType<typeof depositsIn>>;
  noSpendDays: LocalDate[];
  moneyType: ReturnType<typeof moneyType>['result'];
  reportCard: ReturnType<typeof reportCard>;
  /** Each category's usual spend; null until the report card's baseline is there. */
  usual: { category: CategoryId; usualPaise: number }[] | null;
  biggestDay: { date: LocalDate; spentPaise: number } | null;
}

/**
 * Everything the insights read for one cycle as it stands on `today` (up to today while it is open,
 * the whole cycle once closed): totals, bucket health, money type and report card from the engine
 * (engine-spec §13).
 */
export async function cycleFacts(
  db: DbOrTx,
  userId: string,
  tracker: Pick<TrackerRow, 'salaryDay' | 'trackingSince'>,
  span: CycleSpan,
  today: LocalDate,
): Promise<CycleFacts> {
  const open = today <= span.end;
  const asOf = open ? today : span.end;
  // A closed cycle keeps the map it closed with (owner B3; categories.md §5 rule 3).
  const remaps = await remapsForCycle(db, userId, span.start, open);
  const totals = await cycleTotals(db, userId, span, remaps);
  // This cycle's expenses and the earlier ones', in one read.
  const past = pastFullCycles(tracker, span);
  const read = await cycleExpenses(db, userId, { start: (past[0] ?? span).start, end: span.end });
  const within = (s: CycleSpan) => read.filter((e) => e.on >= s.start && e.on <= s.end);
  const expenses = within(span);
  const previous: PastCycle[] = past.map((s) => ({ start: s.start, expenses: within(s) }));
  const plan = await planRowForCycle(db, userId, span.start);
  const deposits = await depositsIn(db, userId, span);
  const planned = plan ? plan.emergencyPaise + plan.investmentPaise : null;
  const { buckets, health } = await bucketsOf(db, plan, totals, deposits.net);
  const mt = moneyType({
    cycle: span,
    asOf,
    trackingSince: tracker.trackingSince as LocalDate,
    expenses,
    remaps,
    saving: {
      planned: planned as Paise | null,
      deposited: deposits.net as Paise,
      depositDates: deposits.dates,
    },
    health,
    previous,
    previousTypes: await previousTypes(db, userId, span.start),
  });
  // Salary days count from after setup (CL 73), so an open cycle is never graded against the setup
  // cycle: the first grade comes on the 4th salary day (CL 32; PRD §8.12 AC 4). A closed cycle is
  // graded against the full cycles before it (GR-1, GR-1a).
  const graded = open ? previous.filter((p) => p.start > tracker.trackingSince) : previous;
  const byDay = new Map<string, number>();
  for (const e of expenses) byDay.set(e.on, (byDay.get(e.on) ?? 0) + e.amount);
  const biggest = [...byDay.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return {
    span,
    asOf,
    remaps,
    totals,
    expenses,
    plan,
    buckets,
    previous,
    dailyPlan: buckets ? dailyPlanOf(buckets, span) : null,
    health,
    deposits,
    noSpendDays: await noSpendDaysIn(db, userId, span),
    moneyType: mt.result,
    reportCard: setupCycleCount(
      reportCard({ cycle: span, asOf, expenses, previous: graded }),
      open && span.start <= tracker.trackingSince,
    ),
    usual: usualByCategory(graded, span, asOf),
    biggestDay: biggest ? { date: biggest[0] as LocalDate, spentPaise: biggest[1] } : null,
  };
}

/**
 * "Usual" per category (PRD §8.3; SH §12.6): the average of the same full cycles the report card
 * grades against, up to the same day while the cycle is open (engine `samePoint`), so "18% more than
 * usual" compares like with like. Null until that baseline has 3 cycles (CL 32). Categories with no
 * usual spend are left out: there is nothing to compare with.
 */
export function usualByCategory(previous: readonly PastCycle[], span: CycleSpan, asOf: LocalDate) {
  const n = GRADE_CONFIG.cycles;
  if (previous.length < n) return null;
  const sums = new Map<CategoryId, number>();
  for (const p of previous.slice(-n))
    for (const e of samePoint(p, span, asOf))
      sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  return CATEGORY_IDS.filter((c) => (sums.get(c) ?? 0) > 0).map((category) => ({
    category,
    usualPaise: roundDivHalfUp(sums.get(category)!, n),
  }));
}

/** A closed cycle's summary, if the close has run (unique per user and cycle start). */
export async function summaryFor(db: DbOrTx, userId: string, cycleStart: string) {
  const [row] = await db
    .select()
    .from(monthlySummaries)
    .where(and(eq(monthlySummaries.userId, userId), eq(monthlySummaries.cycleStart, cycleStart)))
    .limit(1);
  return row ?? null;
}

/** Closed cycles newest first. */
export async function summaries(db: DbOrTx, userId: string) {
  return db
    .select()
    .from(monthlySummaries)
    .where(eq(monthlySummaries.userId, userId))
    .orderBy(desc(monthlySummaries.cycleStart));
}

/**
 * CL 73: salary days count from after setup, so from inside the setup cycle the first grade is 4
 * salary days away, not 3 (the engine counts the cycles still to close; the setup cycle itself
 * never counts).
 */
function setupCycleCount<R extends ReturnType<typeof reportCard>>(r: R, setupCycle: boolean): R {
  return setupCycle && r.status === 'building_baseline'
    ? { ...r, cyclesLeft: r.cyclesLeft + 1 }
    : r;
}
