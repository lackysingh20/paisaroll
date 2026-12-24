import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { and, asc, eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { JOB_NAMES, type JobName } from '../../../src/jobs/registry';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleMoneyTypePushes,
  scheduleSalaryDayPushes,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * Every job of one IST day at the times Terraform gives it, each run twice as a scheduler retry
 * would, against one member. Sunday 1 August 2027 is their salary day, a bill's due date, the last
 * day of one lot of coins, 30 days before the next lot's, and the day after a missed day.
 */
const h = useHarness();
const DAY = '2027-08-01';
const ist = (day: string, time: string) => new Date(`${day}T${time}:00.000+05:30`);
const sender = new TestPushSender('test');
const jobDeps = () => ({
  ...buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: h.deps.smsSender as TestSmsSender,
  }),
  push: sender,
});

/** What each job runs, in its own order (`src/jobs`), and what it reports. */
const RUN: Record<Exclude<JobName, 'privacy-requests'>, () => Promise<object>> = {
  'salary-credit': () => creditSalaries(jobDeps()),
  'cycle-close': async () => ({
    ...(await closeCycles(jobDeps())),
    pushes: (await scheduleSalaryDayPushes(jobDeps())).scheduled,
  }),
  coins: async () => ({
    failed: (await closeAllStreaks(jobDeps())).failed,
    freeze: (await scheduleFreezePushes(jobDeps())).scheduled,
    moneyType: (await scheduleMoneyTypePushes(jobDeps())).scheduled,
  }),
  'coin-expiry': async () => ({
    expired: (await expireCoins(jobDeps())).expired,
    pushes: (await scheduleCoinExpiryPushes(jobDeps())).scheduled,
  }),
  'bill-reminders': () => scheduleBillReminders(jobDeps()),
  nudges: async () => ({ scheduled: (await scheduleDailyNudges(jobDeps())).scheduled }),
  'weekly-checkin': async () => ({
    created: (await generateCheckins(jobDeps())).created,
    pushes: (await scheduleCheckinPushes(jobDeps())).scheduled,
  }),
  'notifications-dispatch': async () => {
    const { sent, skipped, waiting, deferred, failed } = await dispatchDue(jobDeps());
    return { sent, skipped, waiting, deferred, failed };
  },
};

/** The production schedule, read from Terraform (minute, hour and weekday). */
const terraform = readFileSync(
  fileURLToPath(new URL('../../../../../infra/terraform/envs/prod/main.tf', import.meta.url)),
  'utf8',
);
const SCHEDULE = new Map(
  [...terraform.matchAll(/"([a-z-]+)"\s*=\s*\{ schedule = "([^"]+)"/g)].map((m) => [m[1]!, m[2]!]),
);
function isDue(cron: string, minuteOfDay: number, weekday: number) {
  const matches = (field: string, value: number) =>
    field === '*' || (field.startsWith('*/') ? value % +field.slice(2) === 0 : value === +field);
  const [minute, hour, , , dow] = cron.split(' ') as [string, string, string, string, string];
  return (
    matches(minute, minuteOfDay % 60) &&
    matches(hour, Math.floor(minuteOfDay / 60)) &&
    matches(dow, weekday)
  );
}

const did = (result: object) =>
  Object.fromEntries(Object.entries(result).filter(([, v]) => v !== 0 && v !== undefined));

/** Runs the day in 5-minute steps, the dispatcher last; keeps the runs that did something. */
async function wholeDay(day: LocalDate, weekday: number) {
  const timeline: [string, string, object][] = [];
  for (let minute = 0; minute < 24 * 60; minute += 5) {
    const time = new Date(minute * 60_000).toISOString().slice(11, 16);
    h.clock.set(ist(day, time).toISOString());
    for (const name of Object.keys(RUN) as (keyof typeof RUN)[]) {
      if (!isDue(SCHEDULE.get(name)!, minute, weekday)) continue;
      const first = did(await RUN[name]());
      if (Object.keys(first).length) timeline.push([time, name, first]);
      const again = did(await RUN[name]());
      if (Object.keys(again).length) timeline.push([time, `${name} again`, again]);
    }
  }
  return timeline;
}

it('Terraform schedules every job, and this test runs all but the privacy one', () => {
  expect([...SCHEDULE.keys()].sort()).toEqual([...JOB_NAMES].sort());
  expect([...Object.keys(RUN), 'privacy-requests'].sort()).toEqual([...JOB_NAMES].sort());
});

it('one day of jobs: salary, close, freeze, expiry, reminders, check-in and the daily cap', async () => {
  // July: ₹40,000 on the 1st, 15 spends of ₹100, the last 8 on the days 23–30; nothing on the 31st.
  h.clock.set(ist('2027-07-01', '10:00').toISOString());
  const u = await newUser(h);
  await takeQuiz(u);
  expect((await setUpTracker(u, { balancePaise: rs(40_000) })).status).toBe(200);
  await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
  await u.as('PUT', '/devices/push-token', { expoPushToken: 'ExponentPushToken[whole-day]' });
  for (const [name, dueDay] of [
    ['Rent', 1],
    ['Broadband', 3],
  ] as const) {
    const bill = { name, amountPaise: rs(900), dueDay, category: 'rent' };
    expect((await u.as('POST', '/bills', bill)).status).toBe(201);
  }
  for (const [coins, on] of [
    [80, '2026-08-01'],
    [60, '2026-08-31'],
  ] as const) {
    await h.db.insert(schema.coinLedger).values({
      userId: u.id,
      type: 'earn',
      reason: 'support_adjustment',
      coins,
      on,
      expiresOn: `2027${on.slice(4)}`,
    });
  }
  for (const d of [2, 5, 8, 11, 14, 17, 20, 23, 24, 25, 26, 27, 28, 29, 30]) {
    const entryDate = `2027-07-${String(d).padStart(2, '0')}`;
    await insertEntry(h, u.id, { amountPaise: rs(100), entryDate, at: ist(entryDate, '10:00') });
  }
  // The nights before, then the first check-in (a 7-day streak) and a freeze, bought on the 30th.
  for (let d = '2027-07-24' as LocalDate; d <= '2027-07-31'; d = addDays(d, 1)) {
    h.clock.set(ist(d, '01:00').toISOString());
    await RUN.coins();
    if (d !== '2027-07-30') continue;
    h.clock.set(ist(d, '11:00').toISOString());
    await u.renew();
    expect((await u.as('GET', '/checkins/current')).status).toBe(200);
    const freeze = await u.as('POST', '/streak/freezes', undefined, {
      'Idempotency-Key': randomUUID(),
    });
    expect(freeze.status).toBe(200);
  }
  h.clock.set(ist('2027-07-31', '19:00').toISOString());
  await RUN['notifications-dispatch']();
  expect(sender.sent.map((m) => m.data!.kind)).toEqual(['N16']);
  sender.sent.length = 0;

  expect(await wholeDay(DAY as LocalDate, 0)).toEqual([
    ['00:05', 'salary-credit', { credited: 1 }],
    // A second run says the same and adds nothing: one salary entry, checked below.
    ['00:05', 'salary-credit again', { credited: 1 }],
    ['00:10', 'cycle-close', { closed: 1, pushes: 1 }],
    ['00:10', 'cycle-close again', { alreadyClosed: 1 }],
    ['01:00', 'coins', { freeze: 1 }],
    ['02:00', 'coin-expiry', { expired: 1, pushes: 1 }],
    ['09:00', 'notifications-dispatch', { sent: 2 }],
    ['10:00', 'bill-reminders', { scheduled: 2 }],
    ['10:00', 'notifications-dispatch', { sent: 2, deferred: 1 }],
    ['19:00', 'weekly-checkin', { created: 1, pushes: 1 }],
    ['19:00', 'notifications-dispatch', { deferred: 1 }],
    ['21:00', 'nudges', { scheduled: 1 }],
    ['21:00', 'notifications-dispatch', { skipped: 1 }],
  ]);

  // Two class-N pushes at most (G4): the salary-day push and the freeze. Bill reminders don't count.
  expect(sender.sent.map((m) => m.body).sort()).toEqual([
    "Broadband is due on 3 Aug. Mark it paid once it's done.",
    'Rent is due today.',
    'Salary aayi! Your July read is ready and your new month is set up.',
    'We used a streak freeze for yesterday. Your 8-day streak is safe.',
  ]);
  // What lost on the cap: coins at 8 am tomorrow, the check-in at 7 pm tomorrow, no late reminder.
  const pushes = await h.db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, u.id))
    .orderBy(asc(schema.notifications.scheduledFor));
  expect(
    pushes.filter((n) => n.status === 'scheduled').map((n) => [n.kind, n.scheduledFor]),
  ).toEqual([
    ['N17', ist('2027-08-02', '08:00')],
    ['N14', ist('2027-08-02', '19:00')],
  ]);
  expect(pushes.filter((n) => n.kind === 'N12').map((n) => n.skipReason)).toEqual(['daily_cap']);

  // Coins: the freeze took 50 of the 80 that end today, so 30 expire; the 60 are safe for 30 days.
  const ledger = await h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, u.id));
  expect(ledger.map((c) => `${c.reason} ${c.coins}`).sort()).toEqual([
    'balance_fresh 20',
    'expiry -30',
    'lifestyle_within_plan 50',
    'streak_freeze -50',
    'streak_week 20',
    'support_adjustment 60',
    'support_adjustment 80',
    'tracker_setup 50',
  ]);

  // The day as the member sees it at the end of it.
  const salaries = await h.db
    .select()
    .from(schema.entries)
    .where(and(eq(schema.entries.userId, u.id), eq(schema.entries.type, 'salary')));
  expect(salaries).toMatchObject([{ amountPaise: rs(50_000), entryDate: DAY }]);
  await u.renew();
  expect((await u.as('GET', '/coins')).body.balance).toBe(200);
  expect((await u.as('GET', '/streak')).body).toMatchObject({
    current: 8,
    todayLogged: false,
    freezesHeld: 0,
  });
  expect((await u.as('GET', '/tracker/summary')).body).toMatchObject({
    balancePaise: rs(40_000 - 15 * 100 + 50_000),
    outdated: null,
  });
  expect((await u.as('GET', '/insights/monthly-reads')).body.reads).toMatchObject([
    { cycle: { start: '2027-07-01', end: '2027-07-31' } },
  ]);
  const { checkin } = (await u.as('GET', '/checkins/current')).body;
  expect(checkin).toMatchObject({ weekEnding: DAY, first: false });
  expect(checkin.weekDays.map((d: { state: string }) => d.state)).toEqual([
    ...Array(5).fill('logged'),
    'frozen',
    'none',
  ]);
});
