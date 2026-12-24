import { randomUUID } from 'node:crypto';
import { pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { generateCheckins } from '../../../src/modules/checkins';
import { expireCoins } from '../../../src/modules/coins';
import { closeCycles } from '../../../src/modules/cycle-close';
import {
  dispatchDue,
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
import { DOC_VERSION, expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  insertEntry,
  newUser,
  push as pushEvents,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

const h = useHarness();
const { coinLedger, monthlySummaries, notificationPrefs, notifications, users } = schema;
const DAY = 86_400_000;
let push: TestPushSender;
beforeEach(() => {
  push = new TestPushSender('test');
});

/** An IST wall-clock time on a date, as the FakeClock's UTC instant. */
const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

async function at(date: string, time: string, ...us: User[]) {
  h.clock.set(ist(date, time));
  for (const u of us) await u.renew();
}

const dispatch = () =>
  dispatchDue({
    ...buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      smsSender: h.deps.smsSender as TestSmsSender,
    }),
    push,
  });

/** Reminders consented and a push token registered. */
async function optIn(u: User) {
  const consent = await u.as('PUT', '/consents/reminders', {
    status: 'granted',
    documentVersion: DOC_VERSION,
  });
  expect(consent.status).toBe(200);
  const token = `ExponentPushToken[${randomUUID()}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
}

/** A tracker user with pushes on, set up at 10:00 IST on `date`. */
async function trackedUser(date: string, salaryDay = 1) {
  await at(date, '10:00');
  const u = await newUser(h);
  await takeQuiz(u);
  const res = await setUpTracker(u, { salaryDay, balancePaise: rs(40_000) });
  expect(res.status).toBe(200);
  await optIn(u);
  return u;
}

async function logNow(u: User) {
  const res = await pushEvents(h, u, [ev.create(h, expense(h, rs(100)))]);
  expectContract(res, pushEntries, 200);
}

/** Set up on Monday 4 January 2027 and log at 10:00 IST on `days` days in a row from then. */
async function logged(days: number) {
  const u = await trackedUser('2027-01-04');
  for (let i = 0; i < days; i += 1) {
    if (i > 0) {
      h.clock.advance(DAY);
      await u.renew();
    }
    await logNow(u);
  }
  return u;
}

const rowsOf = (u: User) => h.db.select().from(notifications).where(eq(notifications.userId, u.id));

const leave = (u: User) =>
  h.db.update(users).set({ status: 'deletion_scheduled' }).where(eq(users.id, u.id));

describe('job nudges: N12 daily log reminder (notifications §2.3)', () => {
  it('at the default 9 pm slot, once, only when nothing is logged today', async () => {
    const idle = await trackedUser('2027-01-04');
    const busy = await trackedUser('2027-01-04');
    await logNow(busy);

    await at('2027-01-04', '20:45');
    expect(await scheduleDailyNudges(h.deps)).toEqual({ slot: '20:45:00', scheduled: 0 });
    await at('2027-01-04', '21:03');
    expect(await scheduleDailyNudges(h.deps)).toEqual({ slot: '21:00:00', scheduled: 1 });
    expect(await scheduleDailyNudges(h.deps)).toEqual({ slot: '21:00:00', scheduled: 0 });
    expect((await rowsOf(idle)).map((r) => r.dedupeKey)).toEqual(['N12:2027-01-04']);
    expect(await rowsOf(busy)).toEqual([]);

    await dispatch();
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      body: "Log today's spends to keep your streak going.",
      data: { url: 'paisaroll://add', kind: 'N12', variant: 'v1' },
    });
  });

  it("follows the user's own time and switch, and leaves out users waiting for deletion", async () => {
    const early = await trackedUser('2027-01-04');
    const off = await trackedUser('2027-01-04');
    const leaving = await trackedUser('2027-01-04');
    await h.db.insert(notificationPrefs).values([
      { userId: early.id, dailyTime: '20:30' },
      { userId: off.id, daily: false },
    ]);
    await leave(leaving);

    await at('2027-01-04', '20:30');
    expect(await scheduleDailyNudges(h.deps)).toEqual({ slot: '20:30:00', scheduled: 1 });
    await at('2027-01-04', '21:00');
    expect(await scheduleDailyNudges(h.deps)).toEqual({ slot: '21:00:00', scheduled: 0 });
    expect(await rowsOf(early)).toHaveLength(1);
    expect(await rowsOf(off)).toEqual([]);
    expect(await rowsOf(leaving)).toEqual([]);
  });

  it('is dropped when the day is logged before it goes out (§5 criterion 1)', async () => {
    const u = await trackedUser('2027-01-04');
    await at('2027-01-04', '21:00', u);
    await scheduleDailyNudges(h.deps);
    await logNow(u);
    await dispatch();
    expect(push.sent).toHaveLength(0);
    expect(await rowsOf(u)).toMatchObject([
      { kind: 'N12', status: 'skipped', skipReason: 'not_relevant' },
    ]);
  });

  it('v3 names the streak when it is 2 or more; otherwise the next variant is used', async () => {
    const u = await logged(3); // 4–6 January
    const without = await trackedUser('2027-01-04');
    // Two N12s sent on earlier days, so v3 is next in turn for both.
    for (const user of [u, without]) {
      await h.db.insert(notifications).values(
        ['2027-01-01', '2027-01-02'].map((d) => ({
          userId: user.id,
          kind: 'N12',
          channel: 'push' as const,
          dedupeKey: `N12:${d}`,
          status: 'sent' as const,
          scheduledFor: new Date(ist(d, '21:00')),
          sentAt: new Date(ist(d, '21:00')),
        })),
      );
    }
    await at('2027-01-07', '01:00');
    await closeAllStreaks(h.deps);
    await at('2027-01-07', '21:00');
    expect(await scheduleDailyNudges(h.deps)).toMatchObject({ scheduled: 2 });
    await dispatch();
    const bodies = new Map(push.sent.map((m) => [m.data!.variant, m.body]));
    expect(Object.fromEntries(bodies)).toEqual({
      v3: 'Keep your 3-day streak going. One spend is enough.',
      v4: 'Spent nothing today? Tap to mark a no-spend day.',
    });
  });
});

// Conflict-log 107 G4 (owner): notifications.variant records the variant sent, so N12 never sends
// the same variant twice in a row, even when one is passed over (v3 needs a streak of 2 or more).
describe('N12 variants (G4)', () => {
  it('never sends the same N12 variant twice in a row', async () => {
    const u = await trackedUser('2027-01-04');
    // Two N12s sent on earlier days, before the variant was recorded: v3 is next in turn.
    await h.db.insert(notifications).values(
      ['2027-01-01', '2027-01-02'].map((d) => ({
        userId: u.id,
        kind: 'N12',
        channel: 'push' as const,
        dedupeKey: `N12:${d}`,
        status: 'sent' as const,
        scheduledFor: new Date(ist(d, '21:00')),
        sentAt: new Date(ist(d, '21:00')),
      })),
    );
    // No streak, so v3 is passed over for v4.
    await at('2027-01-07', '21:00');
    await scheduleDailyNudges(h.deps);
    await dispatch();
    await at('2027-01-08', '21:00');
    await scheduleDailyNudges(h.deps);
    await dispatch();
    expect(push.sent.map((m) => m.data!.variant)).toEqual(['v4', 'v1']);
    const rows = await h.db
      .select({ key: notifications.dedupeKey, variant: notifications.variant })
      .from(notifications)
      .where(eq(notifications.userId, u.id));
    expect(Object.fromEntries(rows.map((r) => [r.key, r.variant]))).toEqual({
      'N12:2027-01-01': null,
      'N12:2027-01-02': null,
      'N12:2027-01-07': 'v4',
      'N12:2027-01-08': 'v1',
    });
  });
});

describe('job coins: N13 streak freeze used and N16 money type ready', () => {
  it('N13 at 9 am when a held freeze covered yesterday, once', async () => {
    const u = await logged(3); // 4–6 January
    const buy = await u.as('POST', '/streak/freezes', undefined, {
      'Idempotency-Key': randomUUID(),
    });
    expect(buy.status).toBe(200);
    const other = await logged(1);

    await at('2027-01-08', '01:00');
    await closeAllStreaks(h.deps);
    expect(await scheduleFreezePushes(h.deps)).toEqual({ scheduled: 1 });
    expect(await scheduleFreezePushes(h.deps)).toEqual({ scheduled: 0 });
    expect(await rowsOf(u)).toMatchObject([
      {
        kind: 'N13',
        dedupeKey: 'N13:2027-01-07',
        scheduledFor: new Date(ist('2027-01-08', '09:00')),
      },
    ]);
    expect(await rowsOf(other)).toEqual([]);

    await dispatch();
    expect(push.sent).toHaveLength(0);
    await at('2027-01-08', '09:00');
    await dispatch();
    expect(push.sent).toMatchObject([
      {
        body: 'We used a streak freeze for yesterday. Your 3-day streak is safe.',
        data: { url: 'paisaroll://rewards/streak', kind: 'N13', variant: 'v1' },
      },
    ]);
  });

  it('N16 at 7 pm the first night 10 spends and 15 days are in, and never again', async () => {
    const u = await trackedUser('2027-01-01');
    for (let d = '2027-01-01' as LocalDate; d <= '2027-01-28'; d = addDays(d, 3)) {
      await insertEntry(h, u.id, {
        amountPaise: rs(200),
        category: 'food',
        entryDate: d,
        at: new Date(ist(d, '10:00')),
      });
    }
    // As 25 January stood: 9 spends.
    await at('2027-01-26', '01:00');
    expect(await scheduleMoneyTypePushes(h.deps)).toEqual({ scheduled: 0 });
    // As 28 January stood: 10 spends over 28 days.
    await at('2027-01-29', '01:00');
    expect(await scheduleMoneyTypePushes(h.deps)).toEqual({ scheduled: 1 });
    await at('2027-01-30', '01:00');
    expect(await scheduleMoneyTypePushes(h.deps)).toEqual({ scheduled: 0 });
    expect(await rowsOf(u)).toMatchObject([
      { kind: 'N16', dedupeKey: 'N16:first', scheduledFor: new Date(ist('2027-01-29', '19:00')) },
    ]);
    await at('2027-01-29', '19:00');
    await dispatch();
    expect(push.sent).toMatchObject([
      {
        body: 'Your money type is ready. Want to see it?',
        data: { url: 'paisaroll://insights/money-type/reveal', kind: 'N16' },
      },
    ]);
  });
});

describe('job weekly-checkin: N14 check-in ready', () => {
  it('pushes each new weekly check-in with its link, not the first one', async () => {
    const u = await logged(7); // 4–10 January: a 7-day streak
    await optIn(u);
    const first = await u.as('GET', '/checkins/current');
    expect(first.body.checkin).toMatchObject({ first: true });

    await at('2027-01-10', '19:00', u);
    await generateCheckins(h.deps);
    expect(await scheduleCheckinPushes(h.deps)).toEqual({ scheduled: 0 });

    await at('2027-01-17', '19:00', u);
    expect(await generateCheckins(h.deps)).toEqual({ created: 1, skipped: 0 });
    expect(await scheduleCheckinPushes(h.deps)).toEqual({ scheduled: 1 });
    expect(await scheduleCheckinPushes(h.deps)).toEqual({ scheduled: 0 });
    const next = await u.as('GET', '/checkins/current');
    await dispatch();
    expect(push.sent).toMatchObject([
      {
        body: 'Your weekly check-in is ready. 2 minutes, one small win.',
        data: { url: `paisaroll://check-in/${next.body.checkin.id}`, kind: 'N14' },
      },
    ]);
  });

  it('is dropped once the check-in is done', async () => {
    const u = await logged(7);
    expect((await u.as('GET', '/checkins/current')).status).toBe(200);
    await at('2027-01-17', '19:00');
    await generateCheckins(h.deps);
    await scheduleCheckinPushes(h.deps);
    const { weeklyCheckins } = schema;
    await h.db
      .update(weeklyCheckins)
      .set({ completedAt: new Date(ist('2027-01-17', '19:01')) })
      .where(and(eq(weeklyCheckins.userId, u.id), eq(weeklyCheckins.weekEnding, '2027-01-17')));
    await dispatch();
    expect(push.sent).toHaveLength(0);
  });
});

describe('job coin-expiry (SH §13.1, §13.7): expiry rows and N17', () => {
  const lotsOf = (u: User) => h.db.select().from(coinLedger).where(eq(coinLedger.userId, u.id));

  it('N17 30 days before coins expire, caught up within 5 days, with the count and date', async () => {
    const u = await trackedUser('2027-01-04');
    const lots = (await lotsOf(u)).filter((r) => r.type === 'earn');
    expect(lots.length).toBeGreaterThan(0);
    const on = lots[0]!.expiresOn!;
    const coins = lots.filter((r) => r.expiresOn === on).reduce((s, r) => s + r.coins, 0);

    await at(addDays(on as LocalDate, -31), '02:00');
    expect(await scheduleCoinExpiryPushes(h.deps)).toEqual({ scheduled: 0 });
    await at(addDays(on as LocalDate, -28), '02:00', u);
    expect(await scheduleCoinExpiryPushes(h.deps)).toEqual({ scheduled: 1 });
    expect(await scheduleCoinExpiryPushes(h.deps)).toEqual({ scheduled: 0 });
    expect(await rowsOf(u)).toMatchObject([{ kind: 'N17', dedupeKey: `N17:${on}` }]);

    await at(addDays(on as LocalDate, -28), '10:00');
    await dispatch();
    const [, mm, dd] = on.split('-');
    const month = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ][Number(mm) - 1];
    expect(push.sent).toMatchObject([
      {
        body: `${coins} coins expire on ${Number(dd)} ${month} ${on.slice(0, 4)}. You can use them on streak freezes or themes.`,
        data: { url: 'paisaroll://rewards', kind: 'N17', variant: 'v1' },
      },
    ]);
  });

  it('expires what is left of a lot on its date, once, and the balance drops to what is left', async () => {
    const u = await trackedUser('2027-01-04');
    const leaving = await trackedUser('2027-01-04');
    await leave(leaving);
    const earned = (await lotsOf(u)).filter((r) => r.type === 'earn');
    const on = earned[0]!.expiresOn! as LocalDate;

    await at(addDays(on, -1), '02:00');
    expect(await expireCoins(h.deps)).toEqual({ users: 0, expired: 0 });
    await at(on, '02:00', u);
    const first = await expireCoins(h.deps);
    expect(first.users).toBe(1);
    expect(first.expired).toBe(earned.filter((r) => r.expiresOn === on).length);
    expect(await expireCoins(h.deps)).toMatchObject({ expired: 0 });

    const expiry = (await lotsOf(u)).filter((r) => r.type === 'expire');
    expect(expiry.map((r) => [r.reason, r.on])).toEqual(expiry.map(() => ['expiry', on]));
    const ledgerSum = (await lotsOf(u)).reduce((s, r) => s + r.coins, 0);
    const balance = await u.as('GET', '/coins');
    expect(balance.status).toBe(200);
    expect(balance.body.balance).toBe(ledgerSum);
    expect((await lotsOf(leaving)).filter((r) => r.type === 'expire')).toEqual([]);

    const history = await u.as('GET', '/coins/history');
    expect(history.status).toBe(200);
    expect(history.body.entries[0]).toMatchObject({ type: 'expire', reason: 'expiry' });
  });
});

describe('job cycle-close: the one salary-day push (notifications §3)', () => {
  /** Set up on 1 January and spend every 3 days to the 31st: never stale. */
  async function fullCycle() {
    const u = await trackedUser('2027-01-01');
    for (let d = '2027-01-01' as LocalDate; d <= '2027-01-31'; d = addDays(d, 3)) {
      await insertEntry(h, u.id, {
        amountPaise: rs(200),
        category: 'food',
        entryDate: d,
        at: new Date(ist(d, '10:00')),
      });
    }
    return u;
  }

  it('salary added and the read ready: one push at 9 am, merged, no rupee amount', async () => {
    const u = await fullCycle();
    await at('2027-02-01', '00:10', u);
    await closeCycles(h.deps);
    expect(await scheduleSalaryDayPushes(h.deps)).toEqual({ scheduled: 1 });
    expect(await scheduleSalaryDayPushes(h.deps)).toEqual({ scheduled: 0 });
    expect(await rowsOf(u)).toMatchObject([
      { kind: 'N09', scheduledFor: new Date(ist('2027-02-01', '09:00')) },
    ]);
    const [read] = await h.db
      .select()
      .from(monthlySummaries)
      .where(eq(monthlySummaries.userId, u.id));
    const { IDENTITY_KEYS } = await import('@paisaroll/engine');
    const rose =
      IDENTITY_KEYS.indexOf(read!.identityAfter!) > IDENTITY_KEYS.indexOf(read!.identityBefore!);

    await at('2027-02-01', '09:00');
    await dispatch();
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      body: rose
        ? 'Salary day, and good news about your money level. Your January read is ready.'
        : 'Salary aayi! Your January read is ready and your new month is set up.',
      data: { url: 'paisaroll://monthly-read/2027-01-01', kind: 'N09' },
    });
    expect(push.sent[0]!.body).not.toMatch(/₹|\d/);
  });

  it('balance outdated on salary day: N10, asking for the balance first', async () => {
    const u = await trackedUser('2027-01-10'); // nothing logged: the salary is not added
    await at('2027-02-01', '00:10', u);
    await closeCycles(h.deps);
    expect(await scheduleSalaryDayPushes(h.deps)).toEqual({ scheduled: 1 });
    await at('2027-02-01', '09:00');
    await dispatch();
    expect(push.sent).toMatchObject([
      {
        body: 'Salary day! Update your balance, then read how January went.',
        data: { url: 'paisaroll://monthly-read/2027-01-01', kind: 'N10', variant: 'read_v1' },
      },
    ]);
  });

  it('the first salary day, with no month to read yet: the plain salary-day copy to Home', async () => {
    await at('2027-02-01', '00:01');
    const u = await newUser(h);
    await takeQuiz(u);
    expect((await setUpTracker(u, { salaryDay: 1, balancePaise: rs(40_000) })).status).toBe(200);
    await optIn(u);
    const leaving = await trackedUser('2027-01-10');
    await leave(leaving);

    await at('2027-02-01', '00:10', u);
    await closeCycles(h.deps);
    expect(await scheduleSalaryDayPushes(h.deps)).toEqual({ scheduled: 1 });
    await at('2027-02-01', '09:00');
    await dispatch();
    expect(push.sent).toMatchObject([
      {
        body: "Salary aayi! Your new month is set up. See today's ₹ a day.",
        data: { url: 'paisaroll://home', kind: 'N09', variant: 'v1' },
      },
    ]);
    expect(await rowsOf(leaving)).toEqual([]);
  });
});
