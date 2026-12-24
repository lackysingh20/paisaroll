import type { Streak as StreakSchema, StreakWeek as StreakWeekSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, closeDay, FREEZE, type LocalDate, type StreakState } from '@paisaroll/engine';
import { and, asc, between, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { grantBadge } from '../badges';
import { award } from '../coins';
import { loggedDayOf, receivedSince } from '../entries/store';
import { istMidnight, istToday } from '../tracker/dates';
import { eachUser } from '../tracker/each-user';

const { streaks, streakDays, streakFreezes, entries, noSpendDays, trackerProfiles, users } = schema;
type StreakBody = z.infer<typeof StreakSchema>;
type StreakWeekBody = z.infer<typeof StreakWeekSchema>;
type Outcome = (typeof schema.streakDayOutcome.enumValues)[number];

/** offline-sync.md §10 (Proposed): the last 3 closed IST days are closed again on every push. */
export const RECLOSE_DAYS = 3;
// The user's own logging: phone-made entries, and a bill marked paid (conflict-log 107 J4).
// Statement imports and system rows (salary credits) don't count.
const PHONE_SOURCES = ['manual', 'voice', 'text', 'bill'] as const;
const SCAN_CHUNK_DAYS = 366;

/**
 * What the user logged on each IST day in [from, to] (engine-spec §12.2 rules 1–2): a phone-made
 * expense or income, or a bill marked paid, on its logged day, else a "No spend today" tap. An entry deleted later still
 * counts, because the day was logged (Proposed).
 */
async function activity(db: DbOrTx, userId: string, from: LocalDate, to: LocalDate) {
  const since = istMidnight(from);
  const rows = await db
    .select({
      occurredAt: entries.occurredAt,
      occurredAtCorrected: entries.occurredAtCorrected,
      receivedAt: entries.receivedAt,
    })
    .from(entries)
    .where(
      and(
        eq(entries.userId, userId),
        inArray(entries.source, [...PHONE_SOURCES]),
        inArray(entries.type, ['expense', 'income']),
        // The corrected time is never after the receive time (entries/time.ts).
        receivedSince(userId, since),
      ),
    );
  const days = new Map<LocalDate, 'logged' | 'no_spend'>();
  for (const r of rows) {
    const d = loggedDayOf(r);
    if (d >= from && d <= to) days.set(d, 'logged');
  }
  const marks = await db
    .select({ day: noSpendDays.day })
    .from(noSpendDays)
    .where(and(eq(noSpendDays.userId, userId), between(noSpendDays.day, from, to)));
  for (const m of marks)
    if (!days.has(m.day as LocalDate)) days.set(m.day as LocalDate, 'no_spend');
  return days;
}

/** Whether a day is logged for the streak (engine-spec §12.2 rules 1–2), for N12's check (G5). */
export async function loggedOn(db: DbOrTx, userId: string, day: LocalDate) {
  return (await activity(db, userId, day, day)).has(day);
}

/**
 * The closed streak at the end of the day before `from`, and the day its run began: counted days
 * back to a missed day or a gap. A frozen day keeps the run alive without counting (rules 3, 5).
 */
async function runBefore(db: DbOrTx, userId: string, from: LocalDate) {
  let current = 0;
  let runStart: LocalDate | null = null;
  let expected = addDays(from, -1);
  for (;;) {
    const rows = await db
      .select({ day: streakDays.day, outcome: streakDays.outcome })
      .from(streakDays)
      .where(
        and(
          eq(streakDays.userId, userId),
          between(streakDays.day, addDays(expected, -(SCAN_CHUNK_DAYS - 1)), expected),
        ),
      )
      .orderBy(desc(streakDays.day));
    for (const r of rows) {
      if (r.day !== expected || r.outcome === 'missed') return { current, runStart };
      if (r.outcome !== 'frozen') {
        current += 1;
        runStart = r.day as LocalDate;
      }
      expected = addDays(expected, -1);
    }
    if (rows.length < SCAN_CHUNK_DAYS) return { current, runStart };
  }
}

/**
 * Closes every IST day from the last one closed (or the last 3, whichever is earlier) to yesterday
 * with the engine's `closeDay`, so an entry that arrives within 48 hours counts on its logged day:
 * a frozen or missed day becomes logged and its freeze comes back (engine-spec §12.2 rule 3). A
 * freeze covers a day only if it was bought before that day ended. Every 7th streak day earns the
 * weekly coins once (award key per run and count). The caller holds the user lock.
 */
export async function closeRecentDays(tx: Tx, deps: Pick<AppDeps, 'clock'>, userId: string) {
  const { closed, best } = await closeDays(tx, deps, userId);
  return { closed, best };
}

/** `closeRecentDays`, and whether today is logged, from the same read of what was logged. */
async function closeDays(tx: Tx, deps: Pick<AppDeps, 'clock'>, userId: string) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const yesterday = addDays(today, -1);
  const [row] = await tx.select().from(streaks).where(eq(streaks.userId, userId)).limit(1);
  const floor = addDays(today, -RECLOSE_DAYS);
  const afterLast = row?.lastClosedDay ? addDays(row.lastClosedDay as LocalDate, 1) : floor;
  const from = afterLast < floor ? afterLast : floor;

  const prior = await runBefore(tx, userId, from);
  const days = await activity(tx, userId, from, today);
  const todayLogged = days.has(today);
  const freezes = await tx
    .select()
    .from(streakFreezes)
    .where(eq(streakFreezes.userId, userId))
    .orderBy(asc(streakFreezes.purchasedAt), asc(streakFreezes.id));
  // Freezes used inside the window are worked out again from scratch.
  const usedFor = new Map(
    freezes.map((f) => [f.id, f.usedForDay !== null && f.usedForDay >= from ? null : f.usedForDay]),
  );

  let state: StreakState = { current: prior.current, best: row?.best ?? 0, freezesHeld: 0 };
  let runStart = prior.runStart;
  const outcomes: { day: LocalDate; outcome: Outcome }[] = [];
  for (let d = from; d <= yesterday; d = addDays(d, 1)) {
    const dayEnd = istMidnight(addDays(d, 1));
    const held = freezes.filter((f) => usedFor.get(f.id) === null && f.purchasedAt < dayEnd);
    const active = days.get(d);
    const res = closeDay({ ...state, freezesHeld: held.length }, active !== undefined);
    if (res.outcome === 'extended') {
      if (state.current === 0) runStart = d;
      outcomes.push({ day: d, outcome: active! });
      if (res.weekCompleted) {
        await award(tx, deps, userId, {
          reason: 'streak_week',
          on: d,
          awardKey: `streak_week:${runStart}:${res.state.current}`,
        });
        await grantBadge(tx, deps, userId, 'streak_7');
      }
    } else if (res.outcome === 'frozen') {
      usedFor.set(held[0]!.id, d);
      outcomes.push({ day: d, outcome: 'frozen' });
    } else if (res.outcome === 'broken') {
      runStart = null;
      outcomes.push({ day: d, outcome: 'missed' });
    }
    state = res.state;
  }

  // Every read of the streak or the coins comes through here, and most change nothing: write only
  // what did (docs/qa/load-and-performance.md).
  const stored = await tx
    .select({ day: streakDays.day, outcome: streakDays.outcome })
    .from(streakDays)
    .where(and(eq(streakDays.userId, userId), between(streakDays.day, from, yesterday)));
  const before = new Map(stored.map((s) => [s.day, s.outcome]));
  const same =
    stored.length === outcomes.length && outcomes.every((o) => before.get(o.day) === o.outcome);
  if (!same) {
    await tx
      .delete(streakDays)
      .where(and(eq(streakDays.userId, userId), between(streakDays.day, from, yesterday)));
    if (outcomes.length > 0) {
      await tx
        .insert(streakDays)
        .values(outcomes.map((o) => ({ userId, day: o.day, outcome: o.outcome, closedAt: now })));
    }
  }
  for (const f of freezes) {
    const next = usedFor.get(f.id) ?? null;
    if (next === f.usedForDay) continue;
    await tx
      .update(streakFreezes)
      .set(
        next === null
          ? { usedForDay: null, returnedAt: now }
          : { usedForDay: next, returnedAt: null },
      )
      .where(eq(streakFreezes.id, f.id));
  }
  const best = Math.max(row?.best ?? 0, state.best);
  if (row?.current === state.current && row.best === best && row.lastClosedDay === yesterday) {
    return { closed: state.current, best, todayLogged };
  }
  await tx
    .insert(streaks)
    .values({ userId, current: state.current, best, lastClosedDay: yesterday, updatedAt: now })
    .onConflictDoUpdate({
      target: streaks.userId,
      set: { current: state.current, best, lastClosedDay: yesterday, updatedAt: now },
    });
  return { closed: state.current, best, todayLogged };
}

/** The streak's length as `streakNow` gives it, without the reads for the rest of its body. */
export async function currentStreak(tx: Tx, deps: Pick<AppDeps, 'clock'>, userId: string) {
  const { closed, todayLogged } = await closeDays(tx, deps, userId);
  return closed + (todayLogged ? 1 : 0);
}

/**
 * The streak as the phone shows it (D6; PRD §9.5): the closed streak, plus today once today is
 * logged (Proposed: today's tick counts before the day closes). The caller holds the user lock.
 */
export async function streakNow(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
): Promise<StreakBody> {
  const { closed, best, todayLogged } = await closeDays(tx, deps, userId);
  const today = istToday(deps.clock);
  const current = closed + (todayLogged ? 1 : 0);
  const held = await tx
    .select({ id: streakFreezes.id })
    .from(streakFreezes)
    .where(and(eq(streakFreezes.userId, userId), isNull(streakFreezes.usedForDay)));
  const [last] = await tx
    .select({ day: streakDays.day })
    .from(streakDays)
    .where(and(eq(streakDays.userId, userId), inArray(streakDays.outcome, ['logged', 'no_spend'])))
    .orderBy(desc(streakDays.day))
    .limit(1);
  return {
    current,
    best: Math.max(best, current),
    freezesHeld: Math.min(FREEZE.maxHeld, held.length),
    todayLogged,
    lastLoggedDay: todayLogged ? today : (last?.day ?? null),
  };
}

/** GET /streak (Q37): the streak with its last 7 IST days, oldest first. The caller holds the user lock. */
export async function streakWeek(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
): Promise<StreakWeekBody> {
  const streak = await streakNow(tx, deps, userId); // closes every day before today first
  const today = istToday(deps.clock);
  const from = addDays(today, -6);
  const closed = await tx
    .select({ day: streakDays.day, outcome: streakDays.outcome })
    .from(streakDays)
    .where(and(eq(streakDays.userId, userId), between(streakDays.day, from, today)));
  const outcomes = new Map(closed.map((r) => [r.day, r.outcome]));
  const days = Array.from({ length: 7 }, (_, i): StreakWeekBody['days'][number] => {
    const date = addDays(from, i);
    if (date === today) return { date, state: streak.todayLogged ? 'logged' : 'today' };
    const outcome = outcomes.get(date);
    if (outcome === undefined || outcome === 'missed') return { date, state: 'none' };
    return { date, state: outcome === 'frozen' ? 'frozen' : 'logged' };
  });
  return { ...streak, days };
}

/**
 * Job `coins` (01:00 IST; brief item 9; notifications §4): closes the last days for every tracker
 * user, so a streak, a used freeze and the weekly coins are right for users who didn't open the app.
 * Users waiting for deletion are left out (retention §7.2 step 5). Idempotent: closing again from
 * the same day gives the same result. `atOnce` users go in parallel.
 */
export async function closeAllStreaks(deps: Pick<AppDeps, 'db' | 'clock' | 'logger'>, atOnce = 1) {
  const rows = await deps.db
    .select({ userId: trackerProfiles.userId })
    .from(trackerProfiles)
    .innerJoin(users, eq(users.id, trackerProfiles.userId))
    .where(eq(users.status, 'active'))
    .orderBy(asc(trackerProfiles.userId));
  const failed = await eachUser(
    deps,
    'coins',
    rows.map((r) => r.userId),
    (tx, userId) => closeRecentDays(tx, deps, userId),
    undefined,
    atOnce,
  );
  return { users: rows.length, ...failed };
}
