import type {
  Cycle as CycleSchema,
  SaveTrackerProfileRequest,
  TrackerProfile as TrackerProfileSchema,
  TrackerSummary as TrackerSummarySchema,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  addDays,
  attributeCycle,
  currentBalance,
  cycleOf,
  LATE_ENTRY_DAYS,
  leftUntilSalary,
  perDay,
  type Cycle,
  type LocalDate,
  type Paise,
} from '@paisaroll/engine';
import { and, asc, count, desc, eq, gte, lte, max, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { knownSalary, salaryVersions, saveSalary, type SalaryFrom } from '../assessment';
import { getRemaps } from '../categories';
import { customGoalSetAside } from '../goals';
import { award } from '../coins';
import { qualifyReferral } from '../referrals';
import { liveConfig } from '../config/config-service';
import { billsWithSettled, unpaidTotal } from '../bills';
import { balanceEntries, cycleTotals, noSpendTapDays } from '../entries/store';
import { ensureCurrentPlan, planRowForCycle, rollOpeningNow, syncCurrentPlan } from '../plan';
import { asDate, istDateOf, istToday } from './dates';
import { trackerErrors } from './errors';
import { lockUser } from './lock';

const { trackerProfiles, balanceUpdates, monthlySummaries, entries, syncEvents, streaks } = schema;
export type TrackerRow = typeof trackerProfiles.$inferSelect;
type SaveRequest = z.infer<typeof SaveTrackerProfileRequest>;
type TrackerProfileBody = z.infer<typeof TrackerProfileSchema>;
type TrackerSummaryBody = z.infer<typeof TrackerSummarySchema>;
type CycleBody = z.infer<typeof CycleSchema>;

export async function getTrackerRow(db: DbOrTx, userId: string): Promise<TrackerRow | null> {
  const [row] = await db
    .select()
    .from(trackerProfiles)
    .where(eq(trackerProfiles.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function requireTracker(db: DbOrTx, userId: string): Promise<TrackerRow> {
  const row = await getTrackerRow(db, userId);
  if (!row) throw trackerErrors.notSetUp();
  return row;
}

/** The salary cycle containing `today` (engine `cycleOf`, SH §10.7). */
export function cycleAt(row: Pick<TrackerRow, 'salaryDay'>, today: LocalDate): Cycle {
  return cycleOf(today, row.salaryDay);
}

/** The current cycle's start, or today before setup (categories map `effectiveFrom`). */
export async function currentCycleStart(deps: AppDeps, db: DbOrTx, userId: string) {
  const row = await getTrackerRow(db, userId);
  const today = istToday(deps.clock);
  return row ? cycleAt(row, today).start : today;
}

async function toProfileBody(db: DbOrTx, row: TrackerRow): Promise<TrackerProfileBody> {
  return {
    salaryDay: row.salaryDay,
    nextSalaryDay: row.nextSalaryDay,
    balance: { amountPaise: row.balanceBasePaise, updatedAt: row.balanceBaseAt.toISOString() },
    trackingSince: row.trackingSince,
    setUpAt: row.setUpAt.toISOString(),
    salaryPaise: await knownSalary(db, row.userId),
  };
}

export async function getTrackerProfile(db: DbOrTx, userId: string) {
  return toProfileBody(db, await requireTracker(db, userId));
}

/**
 * PUT /tracker/profile. The first save is setup (PRD §6.3): salary day and today's balance, plus the
 * salary only when no known salary exists (skip path or "Not sure"); +50 coins once (SH §13.3).
 * Later saves change the salary (identity now, plan from the next salary day, PRD §4.10 rule 8) or
 * the salary day (from the next cycle; the current cycle keeps its end, Proposed).
 */
export async function saveTrackerProfile(deps: AppDeps, userId: string, body: SaveRequest) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await getTrackerRow(tx, userId);
    if (!existing) return setUp(tx, deps, userId, body, 'tracker', now, today);

    if (body.balancePaise !== undefined) throw trackerErrors.balanceNotHere();
    if (body.salaryPaise !== undefined)
      await changeSalary(tx, deps, userId, body.salaryPaise, 'tracker');
    return toProfileBody(tx, await changeSalaryDay(tx, deps, existing, body.salaryDay));
  });
}

/** First setup inside the caller's transaction and user lock (also the statement apply, J10). */
export async function setUpTracker(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  body: SaveRequest,
  from: SalaryFrom = 'tracker',
) {
  return setUp(tx, deps, userId, body, from, deps.clock.now(), istToday(deps.clock));
}

/** A salary change: identity now, the plan from the next salary day (PRD §4.10 rule 8). */
export async function changeSalary(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  salaryPaise: number,
  from: SalaryFrom,
) {
  const rollOpening = await rollOpeningNow(tx, deps, userId);
  const saved = await saveSalary(tx, deps, userId, salaryPaise, from, {
    ...(rollOpening === null ? {} : { rollOpening }),
  });
  if (saved) await syncCurrentPlan(tx, deps, userId);
}

/** A salary-day change waits for the next cycle; the current day cancels a pending one (Proposed). */
export async function changeSalaryDay(
  tx: Tx,
  deps: AppDeps,
  existing: TrackerRow,
  salaryDay: TrackerRow['salaryDay'],
): Promise<TrackerRow> {
  const nextSalaryDay = salaryDay === existing.salaryDay ? null : salaryDay;
  const [row] = await tx
    .update(trackerProfiles)
    .set({ nextSalaryDay, updatedAt: deps.clock.now() })
    .where(eq(trackerProfiles.userId, existing.userId))
    .returning();
  return row!;
}

/** A new balance base; clears the outdated state (SH §10.6–10.7). Needs the tracker. */
export async function setBalance(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  amountPaise: number,
  source: 'manual' | 'statement',
) {
  const now = deps.clock.now();
  await tx
    .update(trackerProfiles)
    .set({
      balanceBasePaise: amountPaise,
      balanceBaseAt: now,
      outdatedReason: null,
      updatedAt: now,
    })
    .where(eq(trackerProfiles.userId, userId));
  await tx.insert(balanceUpdates).values({ userId, amountPaise, source, at: now });
}

async function setUp(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  body: SaveRequest,
  from: SalaryFrom,
  now: Date,
  today: LocalDate,
) {
  if (body.balancePaise === undefined) throw trackerErrors.balanceRequired();
  if (body.salaryPaise === undefined && (await knownSalary(tx, userId)) === null) {
    throw trackerErrors.salaryRequired();
  }
  // Salary given at setup: the skip path's first salary, or a change to the quiz answer.
  if (body.salaryPaise !== undefined)
    await saveSalary(tx, deps, userId, body.salaryPaise, from, {});
  const [row] = await tx
    .insert(trackerProfiles)
    .values({
      userId,
      salaryDay: body.salaryDay,
      balanceBasePaise: body.balancePaise,
      balanceBaseAt: now,
      trackingSince: today,
      setUpAt: now,
      updatedAt: now,
    })
    .returning();
  await tx
    .insert(balanceUpdates)
    .values({ userId, amountPaise: body.balancePaise, source: 'setup', at: now });
  await award(tx, deps, userId, { reason: 'tracker_setup', on: today, awardKey: 'tracker_setup' });
  await ensureCurrentPlan(tx, deps, userId);
  // The friend finished setup: decide a referral, if they signed up with a code (§4.5 step 4).
  await qualifyReferral(tx, deps, userId, today);
  return toProfileBody(tx, row!);
}

/** PUT /tracker/balance: a new balance base; clears the outdated state (SH §10.6–10.7). */
export async function updateBalance(deps: AppDeps, userId: string, amountPaise: number) {
  await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    await requireTracker(tx, userId);
    await setBalance(tx, deps, userId, amountPaise, 'manual');
  });
  return trackerSummary(deps, deps.db, userId);
}

/** `tracker.reserve_planned_investing` (PRD §14.2; default on, Proposed). */
async function reservePlannedInvesting(db: DbOrTx): Promise<boolean> {
  const v = (await liveConfig(db))?.values['tracker.reserve_planned_investing'];
  return typeof v === 'boolean' ? v : true;
}

/**
 * The spending-money balance (engine-spec §11.3) with the same engine call the phone makes. Salary
 * credits are implicit in `currentBalance`, so the `salary` rows the 00:05 job writes are not added
 * again. Goal deposits and investment entries (CL 39) aren't in it until the engine models them.
 * Each salary edit counts from the next salary day after the IST day it was saved (rule 3), and a
 * "No spend today" tap counts in the salary-credit look-back like an expense (rule 2; D-24).
 */
export async function balanceNow(
  db: DbOrTx,
  _deps: Pick<AppDeps, 'clock'>,
  row: TrackerRow,
  today: LocalDate,
) {
  const setOn = istDateOf(row.balanceBaseAt);
  const salaries = (await salaryVersions(db, row.userId)).map((v) => ({
    on: istDateOf(v.savedAt),
    amount: (v.salary ?? 0) as Paise,
  }));
  return currentBalance({
    balance: {
      amount: row.balanceBasePaise as Paise,
      setOn,
      setAt: row.balanceBaseAt.getTime(),
    },
    salary: salaries[0]?.amount ?? (0 as Paise),
    salaryChanges: salaries.filter((v, i) => i > 0 && v.amount !== salaries[i - 1]!.amount),
    salaryDay: row.salaryDay,
    today,
    entries: await balanceEntries(db, row.userId, { on: setOn }),
    noSpendLoggedOn: await noSpendTapDays(db, row.userId, addDays(setOn, -5)),
  });
}

/**
 * Whether the balance was outdated on any day of a span (SH §10.6): the same engine call as
 * `balanceNow`, made as each day stood, with the balance last entered by then and only what had
 * been logged by then. For the "balance never outdated in the cycle" coins (PRD §9.9).
 */
export async function outdatedDuring(
  db: DbOrTx,
  row: TrackerRow,
  span: { start: LocalDate; end: LocalDate },
): Promise<boolean> {
  const updates = (
    await db
      .select({ at: balanceUpdates.at, amount: balanceUpdates.amountPaise })
      .from(balanceUpdates)
      .where(eq(balanceUpdates.userId, row.userId))
      .orderBy(asc(balanceUpdates.at))
  ).map((u) => ({ ...u, on: istDateOf(u.at) }));
  const first = updates.filter((u) => u.on <= span.start).at(-1) ?? updates[0];
  if (!first) return false;
  const salaries = (await salaryVersions(db, row.userId)).map((v) => ({
    on: istDateOf(v.savedAt),
    amount: (v.salary ?? 0) as Paise,
  }));
  const entries = await balanceEntries(db, row.userId, { on: first.on });
  const taps = await noSpendTapDays(db, row.userId, addDays(first.on, -5));
  for (let d = span.start; d <= span.end; d = addDays(d, 1)) {
    const base = updates.filter((u) => u.on <= d).at(-1);
    if (!base) continue;
    const r = currentBalance({
      balance: { amount: base.amount as Paise, setOn: base.on, setAt: base.at.getTime() },
      salary: salaries[0]?.amount ?? (0 as Paise),
      salaryChanges: salaries.filter((v, i) => i > 0 && v.amount !== salaries[i - 1]!.amount),
      salaryDay: row.salaryDay,
      today: d,
      entries: entries.filter((e) => e.loggedOn <= d),
      noSpendLoggedOn: taps.filter((t) => t <= d),
    });
    if (r.outdated) return true;
  }
  return false;
}

function cycleBody(c: Cycle, status: 'open' | 'closed'): CycleBody {
  return {
    start: c.start,
    end: c.end,
    nextSalaryDate: c.nextSalary,
    status,
    lateEntriesUntil: status === 'closed' ? addDays(c.nextSalary, LATE_ENTRY_DAYS - 1) : null,
  };
}

/** GET /tracker/summary: the money card (PRD §6.18 rules 1–7; engine-spec §11). */
export async function trackerSummary(
  deps: Pick<AppDeps, 'clock'>,
  db: DbOrTx,
  userId: string,
): Promise<TrackerSummaryBody> {
  return (await summaryAndFacts(deps, db, await requireTracker(db, userId))).summary;
}

/** The money card, and what it read on the way, for a caller that needs those too (check-ins). */
export async function summaryAndFacts(deps: Pick<AppDeps, 'clock'>, db: DbOrTx, row: TrackerRow) {
  const userId = row.userId;
  const today = istToday(deps.clock);
  const cycle = cycleAt(row, today);
  const balance = await balanceNow(db, deps, row, today);
  const totals = await cycleTotals(db, userId, cycle, await getRemaps(db, userId));
  const plan = await planRowForCycle(db, userId, cycle.start);

  let setAside: number;
  let lifestyleLeft: number | null = null;
  let beyondRoll = 0;
  if (plan) {
    const emergencyLeft = Math.max(0, plan.emergencyPaise - totals.goalDepositsPaise.emergency);
    const investingLeft = (await reservePlannedInvesting(db))
      ? Math.max(0, plan.investmentPaise - totals.investmentPaise - totals.goalDepositsPaise.custom)
      : 0;
    setAside = emergencyLeft + investingLeft;
    const lifestyleActual = totals.byBucket.lifestyle;
    const d5 = attributeCycle({
      essentialsPlanned: plan.essentialsPaise as Paise,
      essentialsActual: (totals.spentPaise - lifestyleActual) as Paise,
      lifestylePlanned: plan.lifestylePaise as Paise,
      lifestyleActual,
      rollOpening: plan.rollOpeningPaise as Paise,
      rollContribution: plan.rollContributionPaise as Paise,
    });
    lifestyleLeft =
      plan.lifestylePaise + plan.rollOpeningPaise + plan.rollContributionPaise - lifestyleActual;
    beyondRoll = d5.excess;
  } else {
    // The skip path: no plan this cycle, so the custom goals' monthly saving (rule 5).
    setAside = await customGoalSetAside(db, userId, cycle.start);
  }
  const bills = await billsWithSettled(db, userId);
  const billsDue = unpaidTotal(bills, cycle.start, cycle.nextSalary);
  const left = leftUntilSalary({
    balance: balance.balance,
    billsDue: billsDue as Paise,
    setAsideRemaining: setAside as Paise,
  });
  const day = perDay(left, today, row.salaryDay);
  const summary: TrackerSummaryBody = {
    asOf: deps.clock.now().toISOString(),
    cycle: cycleBody(cycle, 'open'),
    balancePaise: balance.balance,
    balanceUpdatedAt: row.balanceBaseAt.toISOString(),
    outdated: !balance.outdated
      ? null
      : balance.skipped.length > 0
        ? 'salary_not_credited'
        : 'stale',
    billsDuePaise: billsDue,
    setAsidePaise: setAside,
    leftUntilSalaryPaise: left,
    perDayPaise: day.perDay,
    daysToSalary: day.daysToSalary,
    spentPaise: totals.spentPaise,
    incomePaise: totals.incomePaise,
    lifestyleLeftPaise: lifestyleLeft,
    beyondRollPaise: beyondRoll,
  };
  return { summary, totals, plan, bills };
}

/**
 * Admin A-02 tracker tab (WS-10 R-8; added by WS10 for the admin console, a read only). The
 * tracker's state without amounts, notes or categories. PROPOSED definitions:
 * - `lastSyncAt`: the latest sync event the phone sent (kept 90 days, offline-sync §4).
 * - Entry counts leave out deleted entries; "last 30 days" is by entry date, today and the 29
 *   IST days before it.
 * - The streak is as the nightly close left it (`streaks` row); today's tick isn't added.
 * - `balanceOutdated` is what the money card shows today (`balanceNow`, SH §10.6).
 */
export async function trackerAdminSummary(
  db: DbOrTx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
) {
  const today = istToday(deps.clock);
  const live = and(eq(entries.userId, userId), eq(entries.deleted, false));
  const [row, [counts], [sync], [streak]] = await Promise.all([
    getTrackerRow(db, userId),
    db
      .select({
        total: count(),
        last30Days: sql<number>`count(*) filter (where ${and(
          gte(entries.entryDate, addDays(today, -29)),
          lte(entries.entryDate, today),
        )})`.mapWith(Number),
        lastEntryOn: max(entries.entryDate),
      })
      .from(entries)
      .where(live),
    db
      .select({ at: max(syncEvents.receivedAt) })
      .from(syncEvents)
      .where(eq(syncEvents.userId, userId)),
    db
      .select({ current: streaks.current, best: streaks.best })
      .from(streaks)
      .where(eq(streaks.userId, userId)),
  ]);
  const cycle = row ? cycleAt(row, today) : null;
  const balance = row ? await balanceNow(db, deps, row, today) : null;
  return {
    cycleStart: cycle?.start ?? null,
    cycleEnd: cycle?.end ?? null,
    lastSyncAt: sync?.at?.toISOString() ?? null,
    entryCounts: { total: counts?.total ?? 0, last30Days: counts?.last30Days ?? 0 },
    balanceUpdatedAt: row?.balanceBaseAt.toISOString() ?? null,
    balanceOutdated: !balance?.outdated
      ? null
      : balance.skipped.length > 0
        ? ('salary_not_credited' as const)
        : ('stale' as const),
    streak: { current: streak?.current ?? 0, best: streak?.best ?? 0 },
    lastEntryOn: counts?.lastEntryOn ?? null,
  };
}

/**
 * GET /cycles: every cycle since tracking started, newest first. Closed cycles come from the
 * summaries the cycle-close job writes; cycles it hasn't closed are worked out with today's salary day.
 */
export async function listCycles(deps: AppDeps, db: DbOrTx, userId: string) {
  const row = await requireTracker(db, userId);
  const today = istToday(deps.clock);
  const current = cycleAt(row, today);
  const closed = await db
    .select({ start: monthlySummaries.cycleStart, end: monthlySummaries.cycleEnd })
    .from(monthlySummaries)
    .where(eq(monthlySummaries.userId, userId))
    .orderBy(desc(monthlySummaries.cycleStart));
  const byStart = new Map(closed.map((c) => [c.start, c]));
  const out: CycleBody[] = [cycleBody(current, 'open')];
  for (let c = cycleAt(row, addDays(current.start, -1)); c.end >= row.trackingSince;) {
    const stored = byStart.get(c.start);
    const span = stored
      ? {
          start: asDate(stored.start),
          end: asDate(stored.end),
          nextSalary: addDays(asDate(stored.end), 1),
        }
      : c;
    out.push(cycleBody(span, 'closed'));
    c = cycleAt(row, addDays(span.start, -1));
  }
  return { cycles: out };
}
