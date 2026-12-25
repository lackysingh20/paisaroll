import type { MonthlyPlan as MonthlyPlanSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  allocate,
  attributeCycle,
  type AssessmentResult,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import { and, asc, desc, eq, gt, lt } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { latestAssessmentRow, latestProfile, type FinancialAnswers } from '../assessment';
import { assessmentErrors } from '../assessment/errors';
import { getRemaps } from '../categories';
import { cycleTotals } from '../entries/store';
import { emergencySaved } from '../goals';
import { cycleAt, getTrackerRow, requireTracker } from '../tracker';
import { istToday } from '../tracker/dates';

const { monthlyPlans, assessments, financialProfiles } = schema;
export type PlanRow = typeof monthlyPlans.$inferSelect;
type MonthlyPlanBody = z.infer<typeof MonthlyPlanSchema>;

/**
 * Closes a cycle's plan at cycle close (engine-spec §5.3; D5): the Roll drawdown, closing and
 * excess from the cycle's lifestyle spend. The closing becomes the next cycle's opening. Returns
 * the attribution, or null on the skip path (no plan). Runs once: a closed plan is left as it is.
 */
export async function closePlan(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  cycleStart: string,
  actual: { spentPaise: number; lifestylePaise: number },
) {
  const plan = await planRowForCycle(tx, userId, cycleStart);
  if (!plan) return null;
  const d5 = attributePlan(plan, actual);
  if (plan.status === 'open') {
    await tx
      .update(monthlyPlans)
      .set({
        status: 'closed',
        rollSpentPaise: d5.rollDrawdown,
        rollClosingPaise: d5.rollClosing,
        rollExcessPaise: d5.excess,
        closedAt: deps.clock.now(),
      })
      .where(eq(monthlyPlans.id, plan.id));
  }
  return { plan, d5 };
}

/**
 * A late entry for a closed cycle (engine-spec §11.7 rule 5, PROPOSED (engine) G27; T-16): D5 is
 * worked out again so the closed plan's Roll line matches its Lifestyle line, and the next cycle's
 * opening Roll moves by the change in the closing (its contribution stays as fixed on salary day).
 * Returns the new closing, or null when the cycle has no closed plan.
 */
export async function reattributeClosedPlan(
  tx: Tx,
  userId: string,
  cycleStart: string,
  actual: { spentPaise: number; lifestylePaise: number },
) {
  const plan = await planRowForCycle(tx, userId, cycleStart);
  if (!plan || plan.status !== 'closed') return null;
  const d5 = attributePlan(plan, actual);
  const delta = d5.rollClosing - (plan.rollClosingPaise ?? 0);
  await tx
    .update(monthlyPlans)
    .set({
      rollSpentPaise: d5.rollDrawdown,
      rollClosingPaise: d5.rollClosing,
      rollExcessPaise: d5.excess,
    })
    .where(eq(monthlyPlans.id, plan.id));
  if (delta !== 0) {
    const [next] = await tx
      .select()
      .from(monthlyPlans)
      .where(and(eq(monthlyPlans.userId, userId), gt(monthlyPlans.cycleStart, cycleStart)))
      .orderBy(asc(monthlyPlans.cycleStart))
      .limit(1);
    if (next) {
      await tx
        .update(monthlyPlans)
        .set({ rollOpeningPaise: Math.max(0, next.rollOpeningPaise + delta) })
        .where(eq(monthlyPlans.id, next.id));
    }
  }
  return d5.rollClosing;
}

export async function planRowForCycle(db: DbOrTx, userId: string, cycleStart: string) {
  const [row] = await db
    .select()
    .from(monthlyPlans)
    .where(and(eq(monthlyPlans.userId, userId), eq(monthlyPlans.cycleStart, cycleStart)))
    .limit(1);
  return row ?? null;
}

async function lastPlanBefore(db: DbOrTx, userId: string, cycleStart: string) {
  const [row] = await db
    .select()
    .from(monthlyPlans)
    .where(and(eq(monthlyPlans.userId, userId), lt(monthlyPlans.cycleStart, cycleStart)))
    .orderBy(desc(monthlyPlans.cycleStart))
    .limit(1);
  return row ?? null;
}

/** D5 for a plan (engine-spec §5.3) from what its cycle spent. */
function attributePlan(plan: PlanRow, actual: { spentPaise: number; lifestylePaise: number }) {
  return attributeCycle({
    essentialsPlanned: plan.essentialsPaise as Paise,
    essentialsActual: (actual.spentPaise - actual.lifestylePaise) as Paise,
    lifestylePlanned: plan.lifestylePaise as Paise,
    lifestyleActual: actual.lifestylePaise as Paise,
    rollOpening: plan.rollOpeningPaise as Paise,
    rollContribution: plan.rollContributionPaise as Paise,
  });
}

/**
 * The opening Roll for a cycle: the last plan's closing Roll, carried forward (PR-BRD §04). Between
 * midnight and the 00:10 close on salary day that plan is still open, so its closing is worked out
 * from the spends so far; the close then fixes it (`openPlanAtClose`).
 */
async function openingRollFor(db: DbOrTx, userId: string, cycleStart: string): Promise<number> {
  const last = await lastPlanBefore(db, userId, cycleStart);
  if (!last) return 0;
  if (last.rollClosingPaise !== null) return last.rollClosingPaise;
  const span = { start: last.cycleStart as LocalDate, end: last.cycleEnd as LocalDate };
  const totals = await cycleTotals(db, userId, span, await getRemaps(db, userId));
  return attributePlan(last, {
    spentPaise: totals.spentPaise,
    lifestylePaise: totals.byBucket.lifestyle,
  }).rollClosing;
}

/**
 * The current cycle's opening Roll, for an assessment run during the cycle (engine-spec §2.2).
 * Null before tracker setup: the quiz-time assessment has no Roll.
 */
export async function rollOpeningNow(tx: DbOrTx, deps: Pick<AppDeps, 'clock'>, userId: string) {
  const tracker = await getTrackerRow(tx, userId);
  if (!tracker) return null;
  const cycle = cycleAt(tracker, istToday(deps.clock));
  const plan = await planRowForCycle(tx, userId, cycle.start);
  return (plan?.rollOpeningPaise ?? (await openingRollFor(tx, userId, cycle.start))) as Paise;
}

/** The plan lines a cycle starts with, from its assessment (also the load seed). */
export function planLines(result: AssessmentResult) {
  const p = result.plan;
  return {
    provisional: result.provisional,
    essentialsPaise: p.essentials,
    emergencyPaise: p.emergency,
    lifestylePaise: p.lifestyle,
    rollPaise: p.roll,
    investmentPaise: p.investment,
    deficitPaise: p.deficit,
    emergencyTargetPaise: p.emergencyTarget,
    rollCapPaise: p.rollCap,
    emergencyComplete: p.emergencyComplete,
    extraIncomePaise: p.extraIncome,
    rollContributionPaise: p.roll,
    emergencyContributionPaise: p.emergency,
  };
}

/** The emergency balance a cycle starts from: the goal's, or the Step 4 answer (PRD §4.10 rule 9). */
async function emergencyOpening(db: DbOrTx, userId: string, start: LocalDate): Promise<number> {
  const saved = await emergencySaved(db, userId, start);
  if (saved !== null) return saved;
  const answers = (await latestProfile(db, userId))?.answers as FinancialAnswers | undefined;
  return answers?.emergencyFund.status === 'known' ? answers.emergencyFund.value : 0;
}

/**
 * A cycle's lines, from an assessment run at any moment of it. With an emergency-fund goal the fund
 * counts as it stood when the cycle began: what is saved during it, even the last rupee of the
 * target, changes the plan from the next cycle (engine-spec §4.1, §5.2 rules 1–2).
 */
async function linesOfCycle(
  db: DbOrTx,
  plan: Pick<PlanRow, 'userId' | 'emergencyOpeningPaise' | 'rollOpeningPaise'>,
  result: AssessmentResult,
) {
  const lines = planLines(result);
  const salary = result.plan.rollCap; // 1 × S (engine-spec §4.2); ₹0 without a salary
  if (salary === 0 || (await emergencySaved(db, plan.userId)) === null) return lines;
  const start = allocate({
    salary,
    mandatory: result.plan.essentials,
    emergencyOpening: plan.emergencyOpeningPaise as Paise,
    rollOpening: plan.rollOpeningPaise as Paise,
  });
  return {
    ...lines,
    emergencyPaise: start.emergency,
    emergencyContributionPaise: start.emergency,
    emergencyComplete: start.emergencyComplete,
    lifestylePaise: start.lifestyle,
    rollPaise: start.roll,
    rollContributionPaise: start.roll,
    investmentPaise: start.investment,
  };
}

/**
 * Makes sure the current cycle has a plan once both the quiz and tracker setup are done. The cycle
 * close job makes later cycles' plans; this covers setup and a quiz taken after setup. `on` is a day
 * in the cycle, today unless a missed close is being caught up.
 */
export async function ensureCurrentPlan(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  on: LocalDate = istToday(deps.clock),
) {
  const tracker = await getTrackerRow(tx, userId);
  const assessment = await latestAssessmentRow(tx, userId);
  if (!tracker || !assessment) return null;
  const cycle = cycleAt(tracker, on);
  const existing = await planRowForCycle(tx, userId, cycle.start);
  if (existing) return existing;
  const opening = {
    userId,
    rollOpeningPaise: await openingRollFor(tx, userId, cycle.start),
    emergencyOpeningPaise: await emergencyOpening(tx, userId, cycle.start),
  };
  const [row] = await tx
    .insert(monthlyPlans)
    .values({
      ...opening,
      cycleStart: cycle.start,
      cycleEnd: cycle.end,
      assessmentId: assessment.id,
      ...(await linesOfCycle(tx, opening, assessment.result as unknown as AssessmentResult)),
      createdAt: deps.clock.now(),
    })
    .onConflictDoNothing()
    .returning();
  return row ?? (await planRowForCycle(tx, userId, cycle.start));
}

/**
 * The new cycle's plan at cycle close, opening at the Roll that was just closed. A member who opened
 * the app after midnight and before the close has the plan already: it takes the closing Roll and,
 * as `syncCurrentPlan` allows, the lines of the assessment made at the close.
 */
export async function openPlanAtClose(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  closed: { rollClosing: number; assessmentId: string } | null,
) {
  const plan = await ensureCurrentPlan(tx, deps, userId);
  if (!plan || !closed || plan.assessmentId === closed.assessmentId) return;
  await tx
    .update(monthlyPlans)
    .set({ rollOpeningPaise: closed.rollClosing })
    .where(eq(monthlyPlans.id, plan.id));
  await syncCurrentPlan(tx, deps, userId);
}

/**
 * The plan of a cycle that has itself ended, when the close before it is caught up: made if the
 * member never opened the app in it, and opening at the Roll that was just closed.
 */
export async function openPastPlan(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  on: LocalDate,
  rollClosing: number | null,
) {
  const plan = await ensureCurrentPlan(tx, deps, userId, on);
  if (!plan || plan.status !== 'open' || rollClosing === null) return;
  await tx
    .update(monthlyPlans)
    .set({ rollOpeningPaise: rollClosing })
    .where(eq(monthlyPlans.id, plan.id));
}

/** The salary a stored assessment was run with. */
async function salaryOfAssessment(db: DbOrTx, assessmentId: string) {
  const [row] = await db
    .select({ answers: financialProfiles.answers })
    .from(assessments)
    .innerJoin(financialProfiles, eq(financialProfiles.id, assessments.profileId))
    .where(eq(assessments.id, assessmentId))
    .limit(1);
  const salary = (row?.answers as FinancialAnswers | undefined)?.salary;
  return salary?.status === 'known' ? salary.value : null;
}

/**
 * After a new assessment: plan-input changes show in this cycle's plan at once, but while the salary
 * differs from the one this cycle's plan was made with, the plan stays as it is: a salary change
 * applies from the next salary day (PRD §4.10 rule 8, J15).
 */
export async function syncCurrentPlan(tx: Tx, deps: Pick<AppDeps, 'clock'>, userId: string) {
  const tracker = await getTrackerRow(tx, userId);
  if (!tracker) return;
  const cycle = cycleAt(tracker, istToday(deps.clock));
  const existing = await planRowForCycle(tx, userId, cycle.start);
  if (!existing) {
    await ensureCurrentPlan(tx, deps, userId);
    return;
  }
  const assessment = await latestAssessmentRow(tx, userId);
  if (!assessment || assessment.id === existing.assessmentId || existing.status !== 'open') return;
  const [was, now] = await Promise.all([
    salaryOfAssessment(tx, existing.assessmentId),
    salaryOfAssessment(tx, assessment.id),
  ]);
  if (was !== now) return;
  await tx
    .update(monthlyPlans)
    .set({
      assessmentId: assessment.id,
      ...(await linesOfCycle(tx, existing, assessment.result as unknown as AssessmentResult)),
    })
    .where(eq(monthlyPlans.id, existing.id));
}

function toBody(row: PlanRow, live: { spent: number; excess: number } | null): MonthlyPlanBody {
  return {
    cycle: { start: row.cycleStart, end: row.cycleEnd },
    status: row.status,
    provisional: row.provisional,
    assessmentId: row.assessmentId,
    planned: {
      essentialsPaise: row.essentialsPaise,
      emergencyPaise: row.emergencyPaise,
      lifestylePaise: row.lifestylePaise,
      rollPaise: row.rollPaise,
      investmentPaise: row.investmentPaise,
      deficitPaise: row.deficitPaise,
      emergencyTargetPaise: row.emergencyTargetPaise,
      rollCapPaise: row.rollCapPaise,
      emergencyComplete: row.emergencyComplete,
      extraIncomePaise: row.extraIncomePaise,
    },
    roll: {
      openingPaise: row.rollOpeningPaise,
      contributionPaise: row.rollContributionPaise,
      spentPaise: live?.spent ?? row.rollSpentPaise,
      closingPaise: row.rollClosingPaise,
      excessPaise: live?.excess ?? row.rollExcessPaise,
    },
    emergency: {
      openingPaise: row.emergencyOpeningPaise,
      contributionPaise: row.emergencyContributionPaise,
    },
  };
}

/** GET /plan/current: the plan, with this cycle's Roll draw so far (D5; categories.md §7 rule 6). */
export async function currentPlan(deps: AppDeps, userId: string) {
  if (!(await latestAssessmentRow(deps.db, userId))) throw assessmentErrors.quizNotTaken();
  const tracker = await requireTracker(deps.db, userId);
  const row = await deps.db.transaction((tx) => ensureCurrentPlan(tx, deps, userId));
  if (!row) throw errors.notFound();
  const cycle = cycleAt(tracker, istToday(deps.clock));
  const totals = await cycleTotals(deps.db, userId, cycle, await getRemaps(deps.db, userId));
  const lifestyleActual = totals.byBucket.lifestyle;
  const d5 = attributeCycle({
    essentialsPlanned: row.essentialsPaise as Paise,
    essentialsActual: (totals.spentPaise - lifestyleActual) as Paise,
    lifestylePlanned: row.lifestylePaise as Paise,
    lifestyleActual,
    rollOpening: row.rollOpeningPaise as Paise,
    rollContribution: row.rollContributionPaise as Paise,
  });
  return toBody(row, { spent: d5.rollDrawdown, excess: d5.excess });
}

const encodeCursor = (cycleStart: string) =>
  Buffer.from(JSON.stringify({ s: cycleStart })).toString('base64url');

function decodeCursor(cursor: string): string {
  try {
    const s = (JSON.parse(Buffer.from(cursor, 'base64url').toString()) as { s?: unknown }).s;
    if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  } catch {
    // fall through
  }
  throw errors.invalidRequest();
}

/** GET /plan/history: plans of earlier cycles, newest first, by cursor (api.md rule 9). */
export async function planHistory(
  deps: AppDeps,
  userId: string,
  page: { cursor?: string | undefined; limit: number },
) {
  const tracker = await getTrackerRow(deps.db, userId);
  if (!tracker) return { plans: [], nextCursor: null };
  const before = page.cursor
    ? decodeCursor(page.cursor)
    : cycleAt(tracker, istToday(deps.clock)).start;
  const rows = await deps.db
    .select()
    .from(monthlyPlans)
    .where(and(eq(monthlyPlans.userId, userId), lt(monthlyPlans.cycleStart, before)))
    .orderBy(desc(monthlyPlans.cycleStart))
    .limit(page.limit + 1);
  const pageRows = rows.slice(0, page.limit);
  return {
    plans: pageRows.map((r) => toBody(r, null)),
    nextCursor:
      rows.length > page.limit ? encodeCursor(pageRows[pageRows.length - 1]!.cycleStart) : null,
  };
}
