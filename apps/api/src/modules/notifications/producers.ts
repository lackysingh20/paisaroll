import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { and, asc, eq, gte, isNotNull, isNull, like, lte, ne, sql } from 'drizzle-orm';
import { HOUR_MS, istDayStart, MINUTE_MS } from '../../core/clock';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { coinsExpiringOn, ledgerRows } from '../coins';
import { salaryDayUsers } from '../cycle-close';
import { cycleFacts } from '../insights/facts';
import { loggedOn } from '../streaks';
import { balanceNow, cycleAt, eachUser, getTrackerRow, istMidnight, istToday } from '../tracker';
import { N17_MIN_DAYS_LEFT } from './params';
import { scheduleForAll, scheduleNotification } from './store';

const {
  coinLedger,
  notificationPrefs,
  notifications,
  streakDays,
  trackerProfiles,
  users,
  weeklyCheckins,
} = schema;

type Deps = Pick<AppDeps, 'db' | 'clock' | 'logger'>;

/** Reminder slots are 15 minutes apart (notifications §2.3, N12). */
const SLOT_MINUTES = 15;
/** The default reminder time when the user never changed it (SH §14.1). */
const DEFAULT_DAILY_TIME = '21:00:00';
/** Users whose same push is planned in one insert. */
const PLAN_TOGETHER = 1_000;
/** N17 is planned 30 days before the coins expire (SH §13.7). */
const N17_DAYS_AHEAD = 30;

/**
 * Plans for each user apart (`eachUser`), so one user's failure stops nobody else. `plan` returns
 * how many it planned. A failed user's are undone; the job's retry plans them again.
 */
export async function planEach(
  deps: Pick<AppDeps, 'db' | 'logger'>,
  job: string,
  userIds: readonly string[],
  plan: (tx: Tx, userId: string) => Promise<number>,
  atOnce = 1,
): Promise<{ scheduled: number; failed?: number }> {
  let scheduled = 0;
  const failed = await eachUser(
    deps,
    job,
    userIds,
    plan,
    (n) => {
      scheduled += n;
    },
    atOnce,
  );
  return { scheduled, ...failed };
}

/** The rows of each user together, in the order the users first appear. */
function byUser<T extends { userId: string }>(rows: readonly T[]) {
  const map = new Map<string, T[]>();
  for (const r of rows) map.set(r.userId, [...(map.get(r.userId) ?? []), r]);
  return map;
}

/** An IST wall-clock time on a day. */
function istAt(day: LocalDate, hour: number): Date {
  return new Date(istMidnight(day).getTime() + hour * HOUR_MS);
}

/**
 * Job `nudges` (every 15 minutes; notifications §2.3): N12 for users whose reminder time is this
 * slot and who haven't logged today. The dispatcher checks again when it sends (G5). Idempotent:
 * one per user and day.
 */
export async function scheduleDailyNudges(deps: Deps, atOnce = 1) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const minutes = Math.floor((now.getTime() - istDayStart(now).getTime()) / MINUTE_MS);
  const slot = Math.floor(minutes / SLOT_MINUTES) * SLOT_MINUTES;
  const time = `${String(Math.floor(slot / 60)).padStart(2, '0')}:${String(slot % 60).padStart(2, '0')}:00`;
  const rows = await deps.db
    .select({ userId: trackerProfiles.userId })
    .from(trackerProfiles)
    .innerJoin(users, eq(users.id, trackerProfiles.userId))
    .leftJoin(notificationPrefs, eq(notificationPrefs.userId, trackerProfiles.userId))
    .where(
      and(
        eq(users.status, 'active'),
        sql`coalesce(${notificationPrefs.daily}, true)`,
        sql`coalesce(${notificationPrefs.dailyTime}, ${DEFAULT_DAILY_TIME}::time) = ${time}::time`,
      ),
    )
    .orderBy(asc(trackerProfiles.userId));
  const planned = await planEach(
    deps,
    'nudges',
    rows.map((r) => r.userId),
    async (tx, userId) => {
      if (await loggedOn(tx, userId, today)) return 0;
      const row = await scheduleNotification(tx, {
        userId,
        kind: 'N12',
        dedupeKey: `N12:${today}`,
        scheduledFor: now,
        at: now,
      });
      return row ? 1 : 0;
    },
    atOnce,
  );
  return { slot: time, ...planned };
}

/**
 * After the 01:00 streak close (`coins` job): N13 at 9 am for each user whose streak used a freeze
 * for yesterday (plan D6). Idempotent: one per user and frozen day.
 */
export async function scheduleFreezePushes(deps: Deps, atOnce = 1) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const yesterday = addDays(today, -1);
  const rows = await deps.db
    .select({ userId: streakDays.userId })
    .from(streakDays)
    .innerJoin(users, eq(users.id, streakDays.userId))
    .where(
      and(
        eq(streakDays.day, yesterday),
        eq(streakDays.outcome, 'frozen'),
        eq(users.status, 'active'),
      ),
    )
    .orderBy(asc(streakDays.userId));
  return planEach(
    deps,
    'coins',
    rows.map((r) => r.userId),
    async (tx, userId) => {
      const row = await scheduleNotification(tx, {
        userId,
        kind: 'N13',
        dedupeKey: `N13:${yesterday}`,
        scheduledFor: istAt(today, 9),
        at: now,
      });
      return row ? 1 : 0;
    },
    atOnce,
  );
}

/**
 * After the 01:00 streak close (`coins` job): N16 at 7 pm the first time the money type is ready
 * (≥ 10 spends and ≥ 15 days of data, SH §12.7), as yesterday stood. Users who already have it
 * planned are passed over. Idempotent: once per user.
 */
export async function scheduleMoneyTypePushes(deps: Deps, atOnce = 1) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const yesterday = addDays(today, -1);
  const rows = await deps.db
    .select({ userId: trackerProfiles.userId })
    .from(trackerProfiles)
    .innerJoin(users, eq(users.id, trackerProfiles.userId))
    .leftJoin(
      notifications,
      and(
        eq(notifications.userId, trackerProfiles.userId),
        eq(notifications.dedupeKey, 'N16:first'),
      ),
    )
    .where(
      and(
        eq(users.status, 'active'),
        isNull(notifications.id),
        lte(trackerProfiles.trackingSince, yesterday),
      ),
    )
    .orderBy(asc(trackerProfiles.userId));
  return planEach(
    deps,
    'coins',
    rows.map((r) => r.userId),
    async (tx, userId) => {
      const tracker = await getTrackerRow(tx, userId);
      if (!tracker) return 0;
      const facts = await cycleFacts(tx, userId, tracker, cycleAt(tracker, yesterday), yesterday);
      if (facts.moneyType.status !== 'ready') return 0;
      const row = await scheduleNotification(tx, {
        userId,
        kind: 'N16',
        dedupeKey: 'N16:first',
        scheduledFor: istAt(today, 19),
        at: now,
      });
      return row ? 1 : 0;
    },
    atOnce,
  );
}

/**
 * After the Sunday check-ins are made (`weekly-checkin` job): N14 for each new weekly one. The
 * first check-in is made when the user opens the app, so it gets no push. Idempotent: one per
 * user and week.
 */
export async function scheduleCheckinPushes(deps: Deps, atOnce = 1) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const rows = await deps.db
    .select({ userId: weeklyCheckins.userId })
    .from(weeklyCheckins)
    .innerJoin(users, eq(users.id, weeklyCheckins.userId))
    .where(
      and(
        eq(weeklyCheckins.weekEnding, today),
        eq(weeklyCheckins.first, false),
        isNull(weeklyCheckins.completedAt),
        eq(users.status, 'active'),
      ),
    )
    .orderBy(asc(weeklyCheckins.userId));
  const n14 = { kind: 'N14', dedupeKey: `N14:${today}`, scheduledFor: now, at: now } as const;
  const out: { scheduled: number; failed?: number } = { scheduled: 0 };
  for (let i = 0; i < rows.length; i += PLAN_TOGETHER) {
    const userIds = rows.slice(i, i + PLAN_TOGETHER).map((r) => r.userId);
    try {
      out.scheduled += await scheduleForAll(deps.db, userIds, n14);
    } catch {
      // One row that can't be written refuses them all: plan these apart, so only that one is left out.
      const each = await planEach(
        deps,
        'weekly-checkin',
        userIds,
        async (tx, userId) => ((await scheduleNotification(tx, { userId, ...n14 })) ? 1 : 0),
        atOnce,
      );
      out.scheduled += each.scheduled;
      if (each.failed) out.failed = (out.failed ?? 0) + each.failed;
    }
  }
  return out;
}

/**
 * Job `coin-expiry` (02:00 IST), after expiring today's lots: N17 at 10 am for coins that expire in
 * 30 days, one per user and expiry date (SH §13.7). Dates up to 5 days nearer are planned too, so a
 * missed run is caught up while the push can still be sent (§1.2). Idempotent per date.
 */
export async function scheduleCoinExpiryPushes(deps: Deps, atOnce = 1) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const from = addDays(today, N17_MIN_DAYS_LEFT);
  const until = addDays(today, N17_DAYS_AHEAD);
  const rows = await deps.db
    .selectDistinct({ userId: coinLedger.userId, on: coinLedger.expiresOn })
    .from(coinLedger)
    .innerJoin(users, eq(users.id, coinLedger.userId))
    .where(
      and(
        eq(coinLedger.type, 'earn'),
        gte(coinLedger.expiresOn, from),
        lte(coinLedger.expiresOn, until),
        eq(users.status, 'active'),
      ),
    )
    .orderBy(asc(coinLedger.userId), asc(coinLedger.expiresOn));
  const lots = byUser(rows);
  const plan = async (tx: Tx, userId: string) => {
    const ledger = await ledgerRows(tx, userId);
    let scheduled = 0;
    for (const { on } of lots.get(userId)!) {
      const day = on as LocalDate;
      if (coinsExpiringOn(ledger, day) === 0) continue;
      const row = await scheduleNotification(tx, {
        userId,
        kind: 'N17',
        dedupeKey: `N17:${day}`,
        scheduledFor: istAt(today, 10),
        at: now,
      });
      if (row) scheduled += 1;
    }
    return scheduled;
  };
  return planEach(deps, 'coin-expiry', [...lots.keys()], plan, atOnce);
}

/**
 * After cycle close (00:10): the one salary-day push at 9 am (§3). N10 when the balance is
 * outdated (salary not added, or the balance too old, SH §10.6), else N09. The dispatcher merges
 * in the monthly read and a level-up when it sends. Idempotent: one per user and salary day, under
 * one key for both kinds, so a re-run after the balance was updated plans nothing more.
 */
export async function scheduleSalaryDayPushes(deps: Deps, atOnce = 1) {
  const now = deps.clock.now();
  const today = istToday(deps.clock);
  const plan = async (tx: Tx, userId: string) => {
    const tracker = await getTrackerRow(tx, userId);
    if (!tracker) return 0;
    const { outdated } = await balanceNow(tx, deps, tracker, today);
    const kind = outdated ? 'N10' : 'N09';
    const row = await scheduleNotification(tx, {
      userId,
      kind,
      dedupeKey: `salary_day:${today}`,
      scheduledFor: istAt(today, 9),
      at: now,
    });
    return row ? 1 : 0;
  };
  return planEach(deps, 'cycle-close', await salaryDayUsers(deps.db, today), plan, atOnce);
}

/** N18 is announced only for friends who joined in the last day (Proposed: no late "just joined"). */
const N18_LOOKBACK_MS = 24 * HOUR_MS;

/**
 * N18 (notifications §2.7): one push to the inviter for each friend who signed up with their
 * code in the last day, due at once (the next allowed slot). Run by the dispatcher before it
 * sends, so sign-up needs no hook. Idempotent: one per inviter and friend (`N18:<friend id>`).
 */
export async function scheduleFriendJoinedPushes(deps: Deps) {
  const now = deps.clock.now();
  const rows = await deps.db
    .select({ userId: sql<string>`${users.referredBy}`, friendId: users.id })
    .from(users)
    .leftJoin(
      notifications,
      and(
        eq(notifications.userId, users.referredBy),
        eq(notifications.dedupeKey, sql`'N18:' || ${users.id}::text`),
      ),
    )
    .where(
      and(
        isNotNull(users.referredBy),
        gte(users.createdAt, new Date(now.getTime() - N18_LOOKBACK_MS)),
        isNull(notifications.id),
      ),
    )
    .orderBy(asc(users.createdAt));
  const friends = byUser(rows);
  return planEach(deps, 'notifications-dispatch', [...friends.keys()], async (tx, userId) => {
    let scheduled = 0;
    for (const { friendId } of friends.get(userId)!) {
      const row = await scheduleNotification(tx, {
        userId,
        kind: 'N18',
        dedupeKey: `N18:${friendId}`,
        scheduledFor: now,
        at: now,
      });
      if (row) scheduled += 1;
    }
    return scheduled;
  });
}

/**
 * N15 (notifications §2.6): a goal crossed milestones from a background event. Only the highest
 * percent crossed is announced, one push per goal and percent (PROPOSED). Due at once; the
 * dispatcher holds it over quiet hours and drops it on the cap (rank 9). It takes the place of the
 * goal's earlier N15 if that hasn't gone yet, so deposits synced together send only the highest.
 * Called for background deposits only (conflict log 95); the app celebrates the others (G9).
 */
export async function planGoalMilestonePush(
  db: DbOrTx,
  input: { userId: string; goalId: string; percents: readonly number[]; at: Date },
) {
  if (input.percents.length === 0) return null;
  const dedupeKey = `N15:${input.goalId}:${Math.max(...input.percents)}`;
  await db
    .update(notifications)
    .set({ status: 'skipped', skipReason: 'not_relevant' })
    .where(
      and(
        eq(notifications.userId, input.userId),
        eq(notifications.status, 'scheduled'),
        like(notifications.dedupeKey, `N15:${input.goalId}:%`),
        ne(notifications.dedupeKey, dedupeKey),
      ),
    );
  return scheduleNotification(db, {
    userId: input.userId,
    kind: 'N15',
    dedupeKey,
    scheduledFor: input.at,
    at: input.at,
  });
}

/**
 * N20 (notifications §2.6): the level rose outside the salary-day flow, from a background
 * recalculation (conflict log 95: a background deposit). One push per assessment.
 */
export async function planLevelUpPush(
  db: DbOrTx,
  input: { userId: string; assessmentId: string; at: Date },
) {
  return scheduleNotification(db, {
    userId: input.userId,
    kind: 'N20',
    dedupeKey: `N20:${input.assessmentId}`,
    scheduledFor: input.at,
    at: input.at,
  });
}

/**
 * PROPOSED: a background deposit that re-ran the assessment without changing the level. An N20 still
 * waiting for the assessment before moves to the new one; otherwise it would be skipped as replaced
 * (`params.ts`), and deposits synced together would lose the rise.
 */
export async function moveLevelUpPush(
  db: DbOrTx,
  input: { userId: string; from: string; to: string },
) {
  await db
    .update(notifications)
    .set({ dedupeKey: `N20:${input.to}` })
    .where(
      and(
        eq(notifications.userId, input.userId),
        eq(notifications.status, 'scheduled'),
        eq(notifications.dedupeKey, `N20:${input.from}`),
      ),
    );
}
