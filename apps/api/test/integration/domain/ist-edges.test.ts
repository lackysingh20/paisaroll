import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { asc, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleSalaryDayPushes,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { eraseDueAccounts } from '../../../src/modules/privacy/erasure';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * Every job, run in the first and in the last second of the IST days where months end: it must act
 * for that IST day and no other, though the UTC date is the day before for the first of them.
 */
const h = useHarness();
const DAY = 86_400_000;
const SALARY_DAYS = [1, 28, 29, 30, 31];
const BILL_DAYS = [1, 2, 3, 28, 29, 30, 31];

interface Edge {
  day: string;
  /** Salary days whose salary is due, with the first day of the cycle that ended the day before. */
  closes: Record<number, string>;
  /** Due days of the monthly bills due that day, and two days later. */
  due: number[];
  dueIn2: number[];
  sunday?: true;
}
/** Worked out by hand from a calendar: 29–31 fall on the last day of a short month. */
const EDGES: Edge[] = [
  { day: '2027-01-28', closes: { 28: '2026-12-28' }, due: [28], dueIn2: [30] },
  { day: '2027-01-29', closes: { 29: '2026-12-29' }, due: [29], dueIn2: [31] },
  { day: '2027-01-30', closes: { 30: '2026-12-30' }, due: [30], dueIn2: [1] },
  { day: '2027-01-31', closes: { 31: '2026-12-31' }, due: [31], dueIn2: [2], sunday: true },
  {
    day: '2027-02-28',
    closes: { 28: '2027-01-28', 29: '2027-01-29', 30: '2027-01-30', 31: '2027-01-31' },
    due: [28, 29, 30, 31],
    dueIn2: [2],
    sunday: true,
  },
  { day: '2027-03-01', closes: { 1: '2027-02-01' }, due: [1], dueIn2: [3] },
  { day: '2027-04-28', closes: { 28: '2027-03-28' }, due: [28], dueIn2: [30, 31] },
  { day: '2027-04-29', closes: { 29: '2027-03-29' }, due: [29], dueIn2: [1] },
  {
    day: '2027-04-30',
    closes: { 30: '2027-03-30', 31: '2027-03-31' },
    due: [30, 31],
    dueIn2: [2],
  },
  { day: '2028-02-28', closes: { 28: '2028-01-28' }, due: [28], dueIn2: [1] },
  {
    day: '2028-02-29',
    closes: { 29: '2028-01-29', 30: '2028-01-30', 31: '2028-01-31' },
    due: [29, 30, 31],
    dueIn2: [2],
  },
  { day: '2028-03-01', closes: { 1: '2028-02-01' }, due: [1], dueIn2: [3] },
];
const TIMES = ['00:00:00', '23:59:59'] as const;

const ist = (day: string, time: string) => new Date(`${day}T${time}.000+05:30`);
const plus = (day: string, n: number) => addDays(day as LocalDate, n) as string;

/** One member for each salary day, set up 70 days before, with a spend three and two days before. */
async function members(day: string) {
  h.clock.set(ist(plus(day, -70), '10:00:00').toISOString());
  const byDay = new Map<number, string>();
  for (const salaryDay of SALARY_DAYS) {
    const u = await newUser(h);
    await takeQuiz(u);
    expect((await setUpTracker(u, { salaryDay })).status).toBe(200);
    for (const n of [-3, -2]) {
      const on = plus(day, n);
      await insertEntry(h, u.id, {
        amountPaise: rs(100),
        entryDate: on,
        at: ist(on, '10:00:00'),
      });
    }
    byDay.set(salaryDay, u.id);
  }
  return byDay;
}
/** One member with no tracker of note, for the jobs that don't look at the salary day. */
async function member(day: string) {
  h.clock.set(ist(plus(day, -70), '10:00:00').toISOString());
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u, { salaryDay: 15 });
  return u;
}
const pushes = (kinds: string[]) =>
  h.db
    .select()
    .from(schema.notifications)
    .where(inArray(schema.notifications.kind, kinds))
    .orderBy(asc(schema.notifications.dedupeKey));

const jobDeps = () =>
  buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender,
  });

const CASES = EDGES.flatMap((edge) => TIMES.map((time) => ({ ...edge, time })));

describe.each(CASES)('$day at $time IST', ({ day, time, closes, due, dueIn2, sunday }) => {
  const now = ist(day, time);
  const run = () => h.clock.set(now.toISOString());

  it('salary-credit and cycle-close take the salary days due, and the cycle just ended', async () => {
    const byDay = await members(day);
    // Every night since they joined, so only the cycle that has just ended is still open.
    for (let n = -69; n < 0; n += 1) {
      h.clock.set(ist(plus(day, n), '00:10:00').toISOString());
      await closeCycles(h.deps);
    }
    const summaries = () => h.db.select().from(schema.monthlySummaries);
    const salaryEntries = () =>
      h.db.select().from(schema.entries).where(eq(schema.entries.type, 'salary'));
    const before = new Set([...(await summaries()), ...(await salaryEntries())].map((r) => r.id));
    run();
    const dueDays = Object.keys(closes).map(Number);
    expect(await creditSalaries(h.deps)).toEqual({
      credited: dueDays.length,
      skipped: 0,
      notDue: 0,
    });
    expect(await closeCycles(h.deps)).toMatchObject({ closed: dueDays.length });
    await scheduleSalaryDayPushes(h.deps);

    const dayOf = (id: string) => [...byDay].find(([, userId]) => userId === id)![0];
    const salaries = (await salaryEntries()).filter((s) => !before.has(s.id));
    expect(salaries.map((s) => [dayOf(s.userId), s.entryDate]).toSorted()).toEqual(
      dueDays.map((d) => [d, day]),
    );
    const closed = (await summaries()).filter((c) => !before.has(c.id));
    expect(closed.map((c) => [dayOf(c.userId), c.cycleStart, c.cycleEnd]).toSorted()).toEqual(
      dueDays.map((d) => [d, closes[d], plus(day, -1)]),
    );
    const plans = await h.db
      .select()
      .from(schema.monthlyPlans)
      .where(eq(schema.monthlyPlans.cycleStart, day));
    expect(plans.map((p) => dayOf(p.userId)).toSorted()).toEqual(dueDays);
    const told = await pushes(['N09', 'N10']);
    expect(told.map((n) => dayOf(n.userId)).toSorted()).toEqual(dueDays);
    for (const n of told) {
      expect(n.dedupeKey).toBe(`salary_day:${day}`);
      expect(n.scheduledFor).toEqual(ist(day, '09:00:00'));
    }
  });

  it('coins closes the day before and leaves today open', async () => {
    const u = await member(day);
    for (const n of [-3, -2]) {
      const on = plus(day, n);
      await insertEntry(h, u.id, { amountPaise: rs(100), entryDate: on, at: ist(on, '10:00:00') });
    }
    run();
    await closeAllStreaks(h.deps);
    const days = await h.db.select().from(schema.streakDays).orderBy(asc(schema.streakDays.day));
    expect(days.map((d) => [d.day, d.outcome])).toEqual([
      [plus(day, -3), 'logged'],
      [plus(day, -2), 'logged'],
      [plus(day, -1), 'missed'],
    ]);
  });

  it('coin-expiry expires what ends today, not tomorrow, and warns 30 days ahead', async () => {
    const u = await member(day);
    const lot = async (expiresOn: string) => {
      const id = randomUUID();
      await h.db.insert(schema.coinLedger).values({
        id,
        userId: u.id,
        type: 'earn',
        reason: 'weekly_checkin',
        coins: 10,
        on: plus(expiresOn, -365),
        expiresOn,
        awardKey: `test:${expiresOn}`,
        createdAt: ist(plus(expiresOn, -365), '10:00:00'),
      });
      return id;
    };
    const ends = await lot(day);
    for (const n of [1, 30, 31]) await lot(plus(day, n));
    run();
    expect(await expireCoins(h.deps)).toMatchObject({ expired: 1 });
    await scheduleCoinExpiryPushes(h.deps);
    const gone = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.type, 'expire'));
    expect(gone).toMatchObject([{ on: day, ref: ends, coins: -10 }]);
    expect(await pushes(['N17'])).toMatchObject([
      { dedupeKey: `N17:${plus(day, 30)}`, scheduledFor: ist(day, '10:00:00') },
    ]);
  });

  it('bill-reminders takes the bills due today and in two days', async () => {
    const u = await member(day);
    const bills = new Map<number, string>();
    for (const dueDay of BILL_DAYS) {
      const body = { name: `Bill ${dueDay}`, amountPaise: rs(100), dueDay, category: 'bills' };
      const res = await u.as('POST', '/bills', body);
      expect(res.status).toBe(201);
      bills.set(dueDay, res.body.id);
    }
    run();
    await scheduleBillReminders(h.deps);
    expect((await pushes(['N07', 'N08'])).map((n) => n.dedupeKey).toSorted()).toEqual(
      [
        ...due.map((d) => `N08:${bills.get(d)}:${day}`),
        ...dueIn2.map((d) => `N07:${bills.get(d)}:${plus(day, 2)}`),
      ].toSorted(),
    );
  });

  it('nudges, the weekly check-in and the dispatcher work on that day', async () => {
    const u = await member(day);
    // The app offers no reminder at these times; the row shows which day the job thinks it is.
    const slot = time === '00:00:00' ? '00:00:00' : '23:45:00';
    await h.db.insert(schema.notificationPrefs).values({ userId: u.id, dailyTime: slot });
    await h.db.insert(schema.weeklyCheckins).values({
      userId: u.id,
      weekEnding: plus(day, -14),
      first: true,
      cards: [],
      availableAt: ist(plus(day, -14), '19:00:00'),
      availableUntil: ist(plus(day, -7), '19:00:00'),
    });
    run();
    expect(await scheduleDailyNudges(h.deps)).toMatchObject({ slot, scheduled: 1 });
    expect(await pushes(['N12'])).toMatchObject([{ dedupeKey: `N12:${day}`, scheduledFor: now }]);

    expect(await generateCheckins(h.deps)).toMatchObject({ created: sunday ? 1 : 0 });
    await scheduleCheckinPushes(h.deps);
    const made = await h.db
      .select()
      .from(schema.weeklyCheckins)
      .where(eq(schema.weeklyCheckins.first, false));
    expect(made.map((c) => [c.weekEnding, c.availableAt])).toEqual(
      sunday ? [[day, ist(day, '19:00:00')]] : [],
    );
    expect((await pushes(['N14'])).map((n) => n.dedupeKey)).toEqual(sunday ? [`N14:${day}`] : []);

    // Both seconds are in the quiet hours, 10 pm to 8 am: all of it waits for the next 8 am.
    const waits = ist(time === '00:00:00' ? day : plus(day, 1), '08:00:00');
    const push = new TestPushSender('test');
    await h.db.insert(schema.consents).values({
      userId: u.id,
      type: 'reminders',
      status: 'granted',
      documentVersion: DOC_VERSION,
      createdAt: new Date(now.getTime() - DAY),
    });
    await h.db
      .update(schema.devices)
      .set({ expoPushToken: 'ExponentPushToken[edge]' })
      .where(eq(schema.devices.userId, u.id));
    await dispatchDue({ ...jobDeps(), push });
    expect(push.sent).toEqual([]);
    for (const n of await pushes(['N12', 'N14'])) {
      expect(n).toMatchObject({ status: 'scheduled', scheduledFor: waits });
    }
  });

  it('privacy-requests erases an account whose wait ends then, not one a second later', async () => {
    h.clock.set(ist(plus(day, -70), '10:00:00').toISOString());
    const [ends, later] = [await newUser(h), await newUser(h)];
    const wait = (userId: string, dueAt: Date) =>
      h.db.insert(schema.privacyRequests).values({
        userId,
        kind: 'delete',
        status: 'scheduled',
        dueAt,
      });
    await wait(ends.id, now);
    await wait(later.id, new Date(now.getTime() + 1_000));
    run();
    expect(await eraseDueAccounts(jobDeps())).toEqual({ erased: 1, failed: 0 });
    const gone = await h.db.select().from(schema.users).where(eq(schema.users.status, 'deleted'));
    expect(gone.map((g) => g.id)).toEqual([ends.id]);
  });
});
