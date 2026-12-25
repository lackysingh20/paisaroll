import type {
  Checkin as CheckinSchema,
  CheckinCard as CheckinCardSchema,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, cycleOf, dayOfWeek, type LocalDate, type SalaryDay } from '@paisaroll/engine';
import { and, asc, between, desc, eq, exists, gt, lte } from 'drizzle-orm';
import type { z } from 'zod';
import { HOUR_MS } from '../../core/clock';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { findAssessment } from '../assessment';
import { unpaidList } from '../bills';
import { award, coinsNow } from '../coins';
import { bucketsOf, cycleExpenses, depositsIn, noSpendDaysIn } from '../insights/facts';
import { currentStreak } from '../streaks';
import {
  eachUser,
  getTrackerRow,
  istMidnight,
  istToday,
  lockUser,
  summaryAndFacts,
  type TrackerRow,
} from '../tracker';
import { checkinErrors } from './errors';

const { streakDays, weeklyCheckins, trackerProfiles, users } = schema;

type Deps = Pick<AppDeps, 'db' | 'clock'>;
type CheckinBody = z.infer<typeof CheckinSchema>;
type Card = z.infer<typeof CheckinCardSchema>;
type CheckinRow = typeof weeklyCheckins.$inferSelect;
type WeekDay = NonNullable<CheckinBody['weekDays']>[number];
/**
 * As stored: the "Your week" card keeps its 7 days with it, worked out with the cards, and the
 * response lifts them to `weekDays` (CI1). A stored column would need a migration; this doesn't.
 */
type StoredCard = Card | (Extract<Card, { kind: 'your_week' }> & { days: WeekDay[] });

/** PRD §9.6 rule 1: the first check-in comes on reaching a 7-day streak. */
const FIRST_AT_STREAK = 7;
/** PROPOSED (Q3): check-ins are generated for Sunday 7 pm IST (infra `weekly-checkin` 0 19 * * 0). */
const GENERATE_HOUR_IST = 19;
const SUNDAY = 0;

/** 7 pm IST on a date. */
function generatedAt(day: LocalDate): Date {
  return new Date(istMidnight(day).getTime() + GENERATE_HOUR_IST * HOUR_MS);
}

/** The first Sunday 7 pm IST after `now` whose date is after `weekEnding` (rule 1: until the next). */
function nextGeneration(now: Date, weekEnding: LocalDate): Date {
  let d = addDays(weekEnding, 1);
  while (dayOfWeek(d) !== SUNDAY) d = addDays(d, 1);
  let at = generatedAt(d);
  while (at <= now) at = new Date(at.getTime() + 7 * 24 * HOUR_MS);
  return at;
}

/**
 * The cards for the 7 days ending `weekEnding` (PRD §9.6 rule 2, Proposed content), each only with
 * data (rule 3; plan §5.2). Worked out once, when the check-in is made.
 */
async function buildCards(
  tx: Tx,
  deps: Deps,
  tracker: TrackerRow,
  weekEnding: LocalDate,
): Promise<StoredCard[]> {
  const userId = tracker.userId;
  const week = { start: addDays(weekEnding, -6), end: weekEnding };
  const expenses = await cycleExpenses(tx, userId, week);
  const noSpend = await noSpendDaysIn(tx, userId, week);
  const cards: StoredCard[] = [];

  // 1. Your week: days logged and streak, and the days themselves for the strip (CI1).
  const logged = new Set<string>([...expenses.map((e) => e.on), ...noSpend]);
  const daysLogged = logged.size;
  const streak = await currentStreak(tx, deps, userId); // closes the days before today first
  if (daysLogged > 0 || streak > 0) {
    const frozen = new Set(
      (
        await tx
          .select({ day: streakDays.day })
          .from(streakDays)
          .where(
            and(
              eq(streakDays.userId, userId),
              between(streakDays.day, week.start, week.end),
              eq(streakDays.outcome, 'frozen'),
            ),
          )
      ).map((r) => r.day),
    );
    const days = Array.from({ length: 7 }, (_, i): WeekDay => {
      const date = addDays(week.start, i);
      return {
        date,
        state: logged.has(date) ? 'logged' : frozen.has(date) ? 'frozen' : 'none',
      };
    });
    cards.push({ kind: 'your_week', daysLogged, streak, days });
  }

  // 2. Spent this week and Lifestyle left this cycle.
  const { summary, totals, plan, bills } = await summaryAndFacts(deps, tx, tracker);
  const spentThisWeekPaise = expenses.reduce((s, e) => s + e.amount, 0);
  // CI1: the Lifestyle bar's whole is from the same plan row the money card's "left" uses.
  cards.push({
    kind: 'spending',
    spentThisWeekPaise,
    lifestyleLeftPaise:
      summary.lifestyleLeftPaise === null ? null : Math.max(0, summary.lifestyleLeftPaise),
    lifestylePlannedPaise: plan
      ? plan.lifestylePaise + plan.rollOpeningPaise + plan.rollContributionPaise
      : null,
  });

  // 3. One win: a goal deposit, then no-spend days, then a bucket within plan.
  const deposits = await depositsIn(tx, userId, week);
  const today = istToday(deps.clock);
  const cycle = cycleOf(today, tracker.salaryDay as SalaryDay);
  if (deposits.net > 0) {
    cards.push({ kind: 'win', win: 'goal_deposit', amountPaise: deposits.net, days: null });
  } else if (noSpend.length > 0) {
    cards.push({ kind: 'win', win: 'no_spend_days', amountPaise: null, days: noSpend.length });
  } else {
    const inCycle = await depositsIn(tx, userId, cycle);
    const { health } = await bucketsOf(tx, plan, totals, inCycle.net);
    const healthy = health ? Object.values(health.buckets).some((h) => h === 'healthy') : false;
    if (healthy) {
      cards.push({ kind: 'win', win: 'bucket_within_plan', amountPaise: null, days: null });
    }
  }

  // 4. One thing to try next week: the first next step.
  const step = (await findAssessment(tx, userId))?.steps[0]?.key;
  if (step) cards.push({ kind: 'try_next', step });

  // 5. Coming up: bills due before salary (at most 3) and days to salary.
  cards.push({
    kind: 'coming_up',
    bills: unpaidList(bills, addDays(today, 1), cycle.nextSalary).slice(0, 3),
    daysToSalary: Math.max(1, summary.daysToSalary),
  });
  return cards;
}

async function insertCheckin(
  tx: Tx,
  deps: Deps,
  tracker: TrackerRow,
  weekEnding: LocalDate,
  window: { from: Date; until: Date },
  first: boolean,
) {
  const [row] = await tx
    .insert(weeklyCheckins)
    .values({
      userId: tracker.userId,
      weekEnding,
      first,
      cards: await buildCards(tx, deps, tracker, weekEnding),
      availableAt: window.from,
      availableUntil: window.until,
      createdAt: deps.clock.now(),
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}

function toBody(row: CheckinRow): CheckinBody {
  let weekDays: WeekDay[] | undefined;
  const cards = (row.cards as StoredCard[]).map((card): Card => {
    if (card.kind !== 'your_week' || !('days' in card)) return card;
    const { days, ...shown } = card;
    weekDays = days;
    return shown;
  });
  return {
    id: row.id,
    weekEnding: row.weekEnding,
    availableUntil: row.availableUntil.toISOString(),
    first: row.first,
    completedAt: row.completedAt?.toISOString() ?? null,
    ...(weekDays ? { weekDays } : {}),
    cards,
  };
}

async function hasAny(db: DbOrTx, userId: string) {
  const [row] = await db
    .select({ id: weeklyCheckins.id })
    .from(weeklyCheckins)
    .where(eq(weeklyCheckins.userId, userId))
    .limit(1);
  return Boolean(row);
}

/**
 * GET /checkins/current: the check-in available now, or null. The first one is made here, on the
 * first read after the streak reaches 7 (rule 1), and stays until the next Sunday's.
 */
export async function currentCheckin(deps: AppDeps, userId: string) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const now = deps.clock.now();
    const tracker = await getTrackerRow(tx, userId);
    if (tracker && !(await hasAny(tx, userId))) {
      if ((await currentStreak(tx, deps, userId)) >= FIRST_AT_STREAK) {
        const today = istToday(deps.clock);
        const until = nextGeneration(now, today);
        await insertCheckin(tx, deps, tracker, today, { from: now, until }, true);
      }
    }
    const [row] = await tx
      .select()
      .from(weeklyCheckins)
      .where(
        and(
          eq(weeklyCheckins.userId, userId),
          lte(weeklyCheckins.availableAt, now),
          gt(weeklyCheckins.availableUntil, now),
        ),
      )
      .orderBy(desc(weeklyCheckins.availableAt))
      .limit(1);
    return { checkin: row ? toBody(row) : null };
  });
}

/** POST /checkins/{id}/complete: Done on the last card, +10 coins once a week (rule 3, Proposed). */
export async function completeCheckin(deps: AppDeps, userId: string, id: string) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const now = deps.clock.now();
    const [row] = await tx
      .select()
      .from(weeklyCheckins)
      .where(and(eq(weeklyCheckins.id, id), eq(weeklyCheckins.userId, userId)))
      .limit(1);
    if (!row || row.availableAt > now || row.availableUntil <= now) throw errors.notFound();
    if (row.completedAt) throw checkinErrors.alreadyCompleted();
    await tx.update(weeklyCheckins).set({ completedAt: now }).where(eq(weeklyCheckins.id, row.id));
    const { coins } = await award(tx, deps, userId, {
      reason: 'weekly_checkin',
      on: istToday(deps.clock),
      ref: row.weekEnding,
      awardKey: `weekly_checkin:${row.weekEnding}`,
    });
    return { coinsAwarded: coins, coins: await coinsNow(tx, deps, userId) };
  });
}

/**
 * Job `weekly-checkin` (Sunday 7 pm IST, PROPOSED Q3): a check-in for the week ending today for each
 * tracker user who has had their first, not waiting for deletion. Available until next Sunday's.
 * Idempotent: one per user and week ending.
 */
export async function generateCheckins(deps: Pick<AppDeps, 'db' | 'clock' | 'logger'>, atOnce = 1) {
  const today = istToday(deps.clock);
  const out: { created: number; skipped: number; failed?: number } = { created: 0, skipped: 0 };
  if (dayOfWeek(today) !== SUNDAY) return out;
  const rows = await deps.db
    .select({
      userId: trackerProfiles.userId,
      hadFirst: exists(
        deps.db
          .select({ id: weeklyCheckins.id })
          .from(weeklyCheckins)
          .where(eq(weeklyCheckins.userId, trackerProfiles.userId)),
      ).mapWith(Boolean),
    })
    .from(trackerProfiles)
    .innerJoin(users, eq(users.id, trackerProfiles.userId))
    .where(eq(users.status, 'active'))
    .orderBy(asc(trackerProfiles.userId));
  const had = rows.filter((r) => r.hadFirst);
  out.skipped = rows.length - had.length;
  const window = { from: generatedAt(today), until: generatedAt(addDays(today, 7)) };
  const failed = await eachUser(
    deps,
    'weekly-checkin',
    had.map((r) => r.userId),
    async (tx, userId) => {
      const tracker = await getTrackerRow(tx, userId);
      return tracker ? insertCheckin(tx, deps, tracker, today, window, false) : null;
    },
    (made) => {
      if (made) out.created += 1;
      else out.skipped += 1;
    },
    atOnce,
  );
  return { ...out, ...failed };
}
