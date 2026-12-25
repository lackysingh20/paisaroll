import { createHash } from 'node:crypto';
import { schema } from '@paisaroll/db';
import {
  addDays,
  cycleOf,
  daysInMonth,
  LATE_ENTRY_DAYS,
  type LocalDate,
  type Paise,
  type SalaryDay,
} from '@paisaroll/engine';
import { and, eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { CYCLE_CLOSE_POLICY } from '../../core/policy';
import { latestAssessmentRow, reassess, salaryVersions } from '../assessment';
import { grantBadge } from '../badges';
import { award } from '../coins';
import { cycleFacts } from '../insights/facts';
import { reportCardBody, type ReportCardBody } from '../insights/service';
import { closePlan, openPlanAtClose } from '../plan';
import {
  balanceNow,
  eachUser,
  getTrackerRow,
  istDateOf,
  istToday,
  outdatedDuring,
  type TrackerRow,
} from '../tracker';

const { trackerProfiles, users, entries, monthlySummaries, userThemes } = schema;

type Deps = Pick<AppDeps, 'db' | 'clock'>;
type JobRunDeps = Pick<AppDeps, 'db' | 'clock' | 'logger'>;

/** The salary days whose salary date is `today`: 29–31 fall on the last day of a short month. */
export function salaryDaysOn(today: LocalDate): SalaryDay[] {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const last = daysInMonth(y, m);
  const days = d === last ? Array.from({ length: 32 - d }, (_, i) => d + i) : [d];
  return days as SalaryDay[];
}

/** Tracker users whose salary date is today, leaving out users waiting for deletion (retention §7.2). */
export async function salaryDayUsers(db: Db, today: LocalDate): Promise<string[]> {
  const rows = await db
    .select({ userId: trackerProfiles.userId, salaryDay: trackerProfiles.salaryDay })
    .from(trackerProfiles)
    .innerJoin(users, eq(users.id, trackerProfiles.userId))
    .where(and(inArray(trackerProfiles.salaryDay, salaryDaysOn(today)), eq(users.status, 'active')))
    .orderBy(trackerProfiles.userId);
  return rows
    .filter((r) => cycleOf(today, r.salaryDay as SalaryDay).start === today)
    .map((r) => r.userId);
}

/** A stable entry id per user and salary date, so a re-run inserts nothing (architecture §4.4). */
function salaryEntryId(userId: string, on: LocalDate): string {
  const b = createHash('sha256').update(`salary:${userId}:${on}`).digest();
  b[6] = (b[6]! & 0x0f) | 0x80;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.subarray(0, 16).toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The salary credited on salary date `on`: the latest edit saved before that day (§11.3 rule 3). */
async function salaryOn(tx: Tx, userId: string, on: LocalDate): Promise<number> {
  const versions = await salaryVersions(tx, userId);
  let amount = versions[0]?.salary ?? 0;
  for (const v of versions.slice(1)) if (istDateOf(v.savedAt) < on) amount = v.salary ?? 0;
  return amount;
}

export type SalaryOutcome = 'credited' | 'skipped' | 'not_due';

/**
 * The 00:05 step for one user (engine-spec §11.3 rule 2): the balance already counts the credit
 * through the engine, so this records it as a read-only `salary` entry for the phone's pull stream,
 * or marks the balance outdated when nothing was logged in the 5 days before. Idempotent.
 */
export async function creditSalary(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  row: TrackerRow,
  today: LocalDate,
) {
  const balance = await balanceNow(tx, deps, row, today);
  if (balance.credited.includes(today)) {
    const now = deps.clock.now();
    await tx
      .insert(entries)
      .values({
        id: salaryEntryId(row.userId, today),
        userId: row.userId,
        type: 'salary',
        amountPaise: await salaryOn(tx, row.userId, today),
        category: null,
        entryDate: today,
        source: 'system',
        occurredAt: now,
        occurredAtCorrected: now,
        receivedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    return 'credited' as const;
  }
  if (balance.skipped.includes(today)) {
    await tx
      .update(trackerProfiles)
      .set({ outdatedReason: 'salary_not_credited' })
      .where(eq(trackerProfiles.userId, row.userId));
    return 'skipped' as const;
  }
  return 'not_due' as const;
}

/** Job `salary-credit` (00:05 IST): every user whose salary date is today, one transaction each. */
export async function creditSalaries(deps: JobRunDeps, atOnce = 1) {
  const today = istToday(deps.clock);
  const out = { credited: 0, skipped: 0, notDue: 0 };
  const failed = await eachUser(
    deps,
    'salary-credit',
    await salaryDayUsers(deps.db, today),
    async (tx, userId): Promise<SalaryOutcome> => {
      const row = await getTrackerRow(tx, userId);
      return row ? creditSalary(tx, deps, row, today) : 'not_due';
    },
    (r) => {
      if (r === 'credited') out.credited += 1;
      else if (r === 'skipped') out.skipped += 1;
      else out.notDue += 1;
    },
    atOnce,
  );
  return { ...out, ...failed };
}

async function selectedTheme(tx: Tx, userId: string) {
  const [row] = await tx
    .select({ theme: userThemes.theme })
    .from(userThemes)
    .where(and(eq(userThemes.userId, userId), eq(userThemes.selected, true)))
    .limit(1);
  return row?.theme ?? 'classic';
}

/**
 * Closes the cycle that ended yesterday for one user (architecture §4.4; engine-spec §5.3, §13;
 * plan §4 stage 9), in this order: the salary step (so a slow 00:05 run never closes a cycle before
 * its salary, PROPOSED in place of a marker), D5 on the plan, the summary with the locked money type
 * and grade, the cycle coins, the identity, then the new cycle's plan. The summary's unique
 * (user, cycle start) makes a re-run return early, so nothing is done twice.
 */
export async function closeCycle(tx: Tx, deps: Deps, row: TrackerRow, today: LocalDate) {
  await creditSalary(tx, deps, row, today);
  const salaryDay = row.salaryDay as SalaryDay;
  const closed = cycleOf(addDays(today, -1), salaryDay);
  if (closed.end < row.trackingSince) return 'not_tracked' as const;
  const [done] = await tx
    .select({ id: monthlySummaries.id })
    .from(monthlySummaries)
    .where(
      and(eq(monthlySummaries.userId, row.userId), eq(monthlySummaries.cycleStart, closed.start)),
    )
    .limit(1);
  if (done) return 'already_closed' as const;

  const span = { start: closed.start, end: closed.end };
  const facts = await cycleFacts(tx, row.userId, row, span, today);
  const lifestylePaise = facts.totals.byBucket.lifestyle;
  const closedPlan = await closePlan(tx, deps, row.userId, closed.start, {
    spentPaise: facts.totals.spentPaise,
    lifestylePaise,
  });
  const before = await latestAssessmentRow(tx, row.userId);

  // Cycle coins (engine-spec §12.4), decided once at the close and never revisited (§11.7 rule 5).
  const ref = closed.start;
  const from = row.trackingSince > closed.start ? (row.trackingSince as LocalDate) : closed.start;
  if (
    closedPlan &&
    closedPlan.d5.lifestyleOverspend === 0 &&
    facts.totals.expenseCount >= CYCLE_CLOSE_POLICY.lifestyleWithinPlanMinExpenses
  ) {
    await award(tx, deps, row.userId, {
      reason: 'lifestyle_within_plan',
      on: today,
      ref,
      awardKey: `lifestyle_within_plan:${ref}`,
    });
  }
  if (!(await outdatedDuring(tx, row, { start: from, end: closed.end }))) {
    await award(tx, deps, row.userId, {
      reason: 'balance_fresh',
      on: today,
      ref,
      awardKey: `balance_fresh:${ref}`,
    });
  }

  // The A Grade badge (PRD §9.7; conflict-log 107 C6): only here, at the close, for the cycle
  // that just closed; a mid-cycle "so far" A never earns it. First time only (grantBadge).
  if (facts.reportCard.status === 'ready' && facts.reportCard.overall === 'A') {
    await grantBadge(tx, deps, row.userId, 'a_grade', closed.start);
  }

  // Identity on salary day (plan §4 stage 9; engine-spec G2): R = the Roll closing.
  const after = closedPlan
    ? await reassess(tx, deps, row.userId, 'cycle_close', {
        rollOpening: closedPlan.d5.rollClosing,
      })
    : null;
  await openPlanAtClose(
    tx,
    deps,
    row.userId,
    closedPlan && after
      ? { rollClosing: closedPlan.d5.rollClosing, assessmentId: after.row.id }
      : null,
  );

  const mt = facts.moneyType;
  const daysLogged = new Set([
    ...facts.expenses.filter((e) => e.on >= from).map((e) => e.on),
    ...facts.noSpendDays,
  ]).size;
  await tx
    .insert(monthlySummaries)
    .values({
      userId: row.userId,
      cycleStart: closed.start,
      cycleEnd: closed.end,
      spentPaise: facts.totals.spentPaise,
      incomePaise: facts.totals.incomePaise,
      savedPaise: facts.deposits.net,
      rollCarriedPaise: closedPlan ? (closedPlan.d5.rollClosing as Paise) : null,
      actuals: { byCategory: facts.totals.byCategory, byBucket: facts.totals.byBucket },
      categoryMap: facts.remaps as Record<string, string>,
      moneyType: mt.status === 'ready' ? mt.type : null,
      moneyTypeAlso: mt.status === 'ready' ? mt.also : null,
      moneyTypeProof: mt.status === 'ready' ? { ...mt.proof } : null,
      // The read paths parse this with the contract; the column itself takes any object.
      reportCard: reportCardBody(facts.reportCard) satisfies ReportCardBody,
      daysLogged,
      noSpendDays: facts.noSpendDays.length,
      identityBefore: before?.identity ?? null,
      identityAfter: after?.row.identity ?? before?.identity ?? null,
      theme: await selectedTheme(tx, row.userId),
      lateEntriesUntil: addDays(today, LATE_ENTRY_DAYS - 1),
      createdAt: deps.clock.now(),
      updatedAt: deps.clock.now(),
    })
    .onConflictDoNothing();
  return 'closed' as const;
}

/**
 * Job `cycle-close` (00:10 IST): every user whose salary date is today, one transaction each, and
 * `atOnce` of them in parallel (most salaries land on the 1st: docs/qa/load-and-performance.md).
 */
export async function closeCycles(deps: JobRunDeps, atOnce = 1) {
  const today = istToday(deps.clock);
  const out = { closed: 0, alreadyClosed: 0, notTracked: 0 };
  const failed = await eachUser(
    deps,
    'cycle-close',
    await salaryDayUsers(deps.db, today),
    async (tx, userId) => {
      const row = await getTrackerRow(tx, userId);
      return row ? closeCycle(tx, deps, row, today) : 'not_tracked';
    },
    (r) => {
      if (r === 'closed') out.closed += 1;
      else if (r === 'already_closed') out.alreadyClosed += 1;
      else out.notTracked += 1;
    },
    atOnce,
  );
  return { ...out, ...failed };
}
