import { createHash } from 'node:crypto';
import { schema } from '@paisaroll/db';
import {
  addDays,
  cycleOf,
  daysInMonth,
  LATE_ENTRY_DAYS,
  type Cycle,
  type LocalDate,
  type Paise,
  type SalaryDay,
} from '@paisaroll/engine';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { CYCLE_CLOSE_POLICY } from '../../core/policy';
import { latestAssessmentRow, reassess, salaryVersions } from '../assessment';
import { grantBadge } from '../badges';
import { award } from '../coins';
import { cycleFacts } from '../insights/facts';
import { reportCardBody, type ReportCardBody } from '../insights/service';
import { closePlan, openPastPlan, openPlanAtClose } from '../plan';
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

/**
 * Cycles that ended before yesterday and were never closed, oldest first: the job didn't run that
 * night, or the account was waiting for deletion. Looks back `catchUpCycles` ended cycles.
 */
export async function missedCycles(db: Db, today: LocalDate): Promise<Map<string, Cycle[]>> {
  const spans = Array.from({ length: 31 }, (_, i) => (i + 1) as SalaryDay).flatMap((salaryDay) => {
    const ended: { salaryDay: SalaryDay; cycle: Cycle }[] = [];
    let cycle = cycleOf(today, salaryDay);
    for (let n = 0; n < CYCLE_CLOSE_POLICY.catchUpCycles; n += 1) {
      cycle = cycleOf(addDays(cycle.start, -1), salaryDay);
      ended.unshift({ salaryDay, cycle });
    }
    return ended.filter((e) => addDays(e.cycle.end, 1) !== today);
  });
  const values = sql.join(
    spans.map(
      ({ salaryDay, cycle }) => sql`(${salaryDay}::int, ${cycle.start}::date, ${cycle.end}::date)`,
    ),
    sql`, `,
  );
  const { rows } = await db.execute<{ user_id: string; salary_day: number; start: string }>(sql`
    select t.user_id, s.salary_day, s.cycle_start::text as start
    from (values ${values}) as s(salary_day, cycle_start, cycle_end)
    join ${trackerProfiles} t on t.salary_day = s.salary_day and t.tracking_since <= s.cycle_end
    join ${users} u on u.id = t.user_id and u.status = 'active'
    where not exists (
      select 1 from ${monthlySummaries} m
      where m.user_id = t.user_id
        and m.cycle_start <= s.cycle_end and m.cycle_end >= s.cycle_start
    )
    order by t.user_id, s.cycle_start`);
  const missed = new Map<string, Cycle[]>();
  for (const r of rows) {
    const cycle = cycleOf(r.start as LocalDate, r.salary_day as SalaryDay);
    missed.set(r.user_id, [...(missed.get(r.user_id) ?? []), cycle]);
  }
  return missed;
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
 * Closes the cycle that ended the day before `salaryDate` for one user (architecture §4.4; engine-spec §5.3, §13;
 * plan §4 stage 9), in this order: the salary step (so a slow 00:05 run never closes a cycle before
 * its salary, PROPOSED in place of a marker), D5 on the plan, the summary with the locked money type
 * and grade, the cycle coins, the identity, then the new cycle's plan. The summary's unique
 * (user, cycle start) makes a re-run return early, so nothing is done twice.
 *
 * `salaryDate` is today, or an earlier one when a missed close is caught up. Then the coins are dated
 * today, and the identity is worked out only at the newest close: an older Roll says nothing about now.
 */
export async function closeCycle(tx: Tx, deps: Deps, row: TrackerRow, salaryDate: LocalDate) {
  await creditSalary(tx, deps, row, salaryDate);
  const today = istToday(deps.clock);
  const salaryDay = row.salaryDay as SalaryDay;
  const closed = cycleOf(addDays(salaryDate, -1), salaryDay);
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
  const facts = await cycleFacts(tx, row.userId, row, span, salaryDate);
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
  const rollClosing = closedPlan ? closedPlan.d5.rollClosing : null;
  const newest = cycleOf(today, salaryDay).start === salaryDate;
  const after =
    newest && rollClosing !== null
      ? await reassess(tx, deps, row.userId, 'cycle_close', { rollOpening: rollClosing })
      : null;
  if (newest) {
    await openPlanAtClose(
      tx,
      deps,
      row.userId,
      rollClosing !== null && after ? { rollClosing, assessmentId: after.row.id } : null,
    );
  } else {
    await openPastPlan(tx, deps, row.userId, salaryDate, rollClosing);
  }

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
      lateEntriesUntil: addDays(salaryDate, LATE_ENTRY_DAYS - 1),
      createdAt: deps.clock.now(),
      updatedAt: deps.clock.now(),
    })
    .onConflictDoNothing();
  return 'closed' as const;
}

/**
 * Job `cycle-close` (00:10 IST): every user whose salary date is today, and any with a cycle that was
 * never closed. One transaction each, and `atOnce` of them in parallel (most salaries land on the
 * 1st: docs/qa/load-and-performance.md). Returns `caughtUp`, in cycles, when there were any.
 */
export async function closeCycles(deps: JobRunDeps, atOnce = 1) {
  const today = istToday(deps.clock);
  const due = new Set(await salaryDayUsers(deps.db, today));
  const missed = await missedCycles(deps.db, today);
  const out = { closed: 0, alreadyClosed: 0, notTracked: 0 };
  let caughtUp = 0;
  const failed = await eachUser(
    deps,
    'cycle-close',
    [...new Set([...due, ...missed.keys()])].sort(),
    async (tx, userId) => {
      const row = await getTrackerRow(tx, userId);
      let late = 0;
      for (const c of (row && missed.get(userId)) ?? [])
        if ((await closeCycle(tx, deps, row!, addDays(c.end, 1))) === 'closed') late += 1;
      if (!due.has(userId)) return { late, result: null };
      return { late, result: row ? await closeCycle(tx, deps, row, today) : 'not_tracked' };
    },
    ({ late, result }) => {
      caughtUp += late;
      if (result === 'closed') out.closed += 1;
      else if (result === 'already_closed') out.alreadyClosed += 1;
      else if (result === 'not_tracked') out.notTracked += 1;
    },
    atOnce,
  );
  return { ...out, ...(caughtUp ? { caughtUp } : {}), ...failed };
}
