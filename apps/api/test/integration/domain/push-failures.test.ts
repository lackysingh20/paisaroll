import { randomUUID } from 'node:crypto';
import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import { runJob } from '../../../src/jobs/run';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
  scheduleFreezePushes,
  scheduleMoneyTypePushes,
  scheduleNotification,
  scheduleSalaryDayPushes,
} from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { TEST_ENV, testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { insertEntry, istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

// Most pushes are planned once, for the users due today, so one user whose row can't be written or
// sent must not stop the run for everyone after them (as in job-failures.test.ts).
const h = useHarness();
const { notifications } = schema;
let push: TestPushSender;
beforeEach(() => {
  push = new TestPushSender('test');
});

const at = (date: string, time: string) => h.clock.set(`${date}T${time}:00+05:30`);

/** Three tracker users, set up on Monday 4 January 2027 unless given; runs take them in id order. */
async function threeUsers(salaryDay = 7, setUpAt = '2027-01-04T10:00:00+05:30') {
  h.clock.set(setUpAt);
  const all: User[] = [];
  for (let i = 0; i < 3; i++) {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u, { salaryDay });
    all.push(u);
  }
  return all.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Makes the database refuse one user's notifications until the test ends. */
async function refuseNotifications(userId: string) {
  await h.pool.query(`
    create or replace function test_refuse() returns trigger language plpgsql as
      $$ begin raise exception 'refused'; end $$;
    create trigger test_refuse before insert or update on notifications for each row
      when (new.user_id = '${userId}') execute function test_refuse();`);
}
const allowAgain = () => h.pool.query('drop function if exists test_refuse cascade');
afterEach(allowAgain);

const planned = async (kind: string) =>
  (await h.db.select().from(notifications).where(eq(notifications.kind, kind)))
    .map((r) => r.userId)
    .sort();
const ids = (us: Pick<User, 'id'>[]) => us.map((u) => u.id).sort();

const failuresOf = (userId: string) =>
  h.logs.lines
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .filter((l) => l.code === 'job_user_failed' && l.user_id === userId)
    .map((l) => l.job);

/** Runs a producer while the first user's rows are refused, then again once they aren't. */
async function firstFails(all: User[], kind: string, job: string, run: () => Promise<unknown>) {
  const [bad, ...others] = all;
  await refuseNotifications(bad!.id);
  expect(await run()).toMatchObject({ scheduled: 2, failed: 1 });
  expect(await planned(kind)).toEqual(ids(others));
  expect(failuresOf(bad!.id)).toEqual([job]);

  await allowAgain();
  const again = await run();
  expect(again).toMatchObject({ scheduled: 1 });
  expect(again).not.toHaveProperty('failed');
  expect(await planned(kind)).toEqual(ids(all));
}

describe('one user failing while pushes are planned', () => {
  it('nudges: N12 still goes to the others', async () => {
    const all = await threeUsers();
    at('2027-01-04', '21:00');
    await firstFails(all, 'N12', 'nudges', () => scheduleDailyNudges(h.deps));
  });

  it('coins: N13 still goes to the others', async () => {
    const all = await threeUsers();
    await h.db
      .insert(schema.streakDays)
      .values(all.map((u) => ({ userId: u.id, day: '2027-01-05', outcome: 'frozen' as const })));
    at('2027-01-06', '01:00');
    await firstFails(all, 'N13', 'coins', () => scheduleFreezePushes(h.deps));
  });

  it('coins: N16 still goes to the others', async () => {
    const all = await threeUsers(1);
    for (const u of all) {
      for (let d = '2027-01-04' as LocalDate; d <= '2027-01-24'; d = addDays(d, 2)) {
        await insertEntry(h, u.id, { amountPaise: rs(200), entryDate: d });
      }
    }
    at('2027-01-26', '01:00');
    await firstFails(all, 'N16', 'coins', () => scheduleMoneyTypePushes(h.deps));
  });

  it('weekly-checkin: N14 still goes to the others', async () => {
    const all = await threeUsers();
    at('2027-01-10', '19:00');
    await h.db.insert(schema.weeklyCheckins).values(
      all.map((u) => ({
        userId: u.id,
        weekEnding: '2027-01-10',
        first: false,
        cards: [],
        availableAt: h.clock.now(),
        availableUntil: h.clock.now(),
      })),
    );
    await firstFails(all, 'N14', 'weekly-checkin', () => scheduleCheckinPushes(h.deps));
  });

  it('coin-expiry: N17 still goes to the others', async () => {
    const all = await threeUsers(); // coins earned at set-up
    await h.db.update(schema.coinLedger).set({ expiresOn: '2027-02-04' });
    at('2027-01-05', '02:00');
    await firstFails(all, 'N17', 'coin-expiry', () => scheduleCoinExpiryPushes(h.deps));
  });

  it('cycle-close: the salary-day push still goes to the others', async () => {
    const all = await threeUsers();
    at('2027-01-07', '00:10');
    await firstFails(all, 'N10', 'cycle-close', () => scheduleSalaryDayPushes(h.deps));
  });

  it('bill-reminders: N08 still goes to the others', async () => {
    const all = await threeUsers();
    for (const u of all) {
      const res = await u.as('POST', '/bills', {
        name: 'Rent',
        amountPaise: rs(15_000),
        dueDay: 12,
        category: 'rent',
      });
      expect(res.status).toBe(201);
    }
    at('2027-01-12', '10:00');
    await firstFails(all, 'N08', 'bill-reminders', () => scheduleBillReminders(h.deps));
  });
});

const dispatch = () =>
  dispatchDue({
    ...buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      smsSender: h.deps.smsSender,
    }),
    push,
  });

/** Three users with reminders on and a push token. */
async function threeReachable() {
  const all = await threeUsers();
  for (const u of all) {
    const consent = await u.as('PUT', '/consents/reminders', {
      status: 'granted',
      documentVersion: DOC_VERSION,
    });
    expect(consent.status).toBe(200);
    const token = `ExponentPushToken[${randomUUID()}]`;
    expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  }
  return all;
}

describe('one user failing in notifications-dispatch', () => {
  it('still sends to the others, counts only what was saved, and the next run finishes', async () => {
    const all = await threeReachable();
    const [bad, ...others] = all;
    // Two are due for the first user: neither may be counted when their save is undone.
    for (const [i, u] of [bad!, ...all].entries()) {
      await scheduleNotification(h.db, {
        userId: u.id,
        kind: i === 0 ? 'N19' : 'N18',
        dedupeKey: `${i === 0 ? 'N19' : 'N18'}:due-${i}`,
        scheduledFor: h.clock.now(),
        at: h.clock.now(),
      });
    }
    await refuseNotifications(bad!.id);
    expect(await dispatch()).toEqual({
      sent: 2,
      skipped: 0,
      waiting: 0,
      deferred: 0,
      failed: 0,
      providerErrors: 0,
      usersFailed: 1,
    });
    expect(failuresOf(bad!.id)).toEqual(['notifications-dispatch']);
    const sent = await h.db.select().from(notifications).where(eq(notifications.status, 'sent'));
    expect(sent.map((r) => r.userId).sort()).toEqual(ids(others));

    await allowAgain();
    const again = await dispatch();
    expect(again).not.toHaveProperty('usersFailed');
    const left = await h.db
      .select()
      .from(notifications)
      .where(eq(notifications.status, 'scheduled'));
    expect(left).toEqual([]);
  });

  it('still plans N18 for the other inviters, and sends everything else that is due', async () => {
    const all = await threeReachable();
    const [bad, ...others] = all;
    for (const u of all) {
      const [row] = await h.db.select().from(schema.users).where(eq(schema.users.id, u.id));
      await newUser(h, { referralCode: row!.referralCode.toLowerCase(), attestation: 'pass' });
    }
    await refuseNotifications(bad!.id);
    expect(await dispatch()).toMatchObject({ sent: 2, usersFailed: 1 });
    expect(await planned('N18')).toEqual(ids(others));

    await allowAgain();
    expect(await dispatch()).toMatchObject({ sent: 1 });
    expect(await planned('N18')).toEqual(ids(all));
  });
});

describe('the jobs that plan or send pushes', () => {
  // Set as Cloud Run gives them; the jobs run on the real clock.
  beforeEach(() => {
    const db = new URL(inject('databaseUrl'));
    const env: Record<string, string> = {
      ...TEST_ENV,
      DB_HOST: db.hostname,
      DB_PORT: db.port,
      DB_NAME: db.pathname.slice(1),
      DB_USER: decodeURIComponent(db.username),
      DB_PASSWORD: decodeURIComponent(db.password),
      DB_SSL: 'disable',
      LOG_LEVEL: 'fatal',
    };
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    process.exitCode = undefined;
  });

  /** One user with every kind of push due now, whatever the time of day. */
  async function everythingDue() {
    const now = new Date();
    const today = istDay(now) as LocalDate;
    const start = addDays(today, -28);
    const [u] = await threeUsers(Number(today.slice(8)), `${start}T10:00:00+05:30`);
    for (let d = start; d < today; d = addDays(d, 2)) {
      await insertEntry(h, u!.id, { amountPaise: rs(200), entryDate: d });
    }
    await h.db.insert(schema.weeklyCheckins).values({
      userId: u!.id,
      weekEnding: today,
      first: false,
      cards: [],
      availableAt: now,
      availableUntil: now,
    });
    await h.db.update(schema.coinLedger).set({ expiresOn: addDays(today, 30) });
    const bill = await u!.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(15_000),
      dueDay: Number(today.slice(8)),
      category: 'rent',
    });
    expect(bill.status).toBe(201);
    await scheduleNotification(h.db, {
      userId: u!.id,
      kind: 'N18',
      dedupeKey: 'N18:job',
      scheduledFor: new Date(now.getTime() - 3_600_000),
      at: now,
    });
    // The next slot too, in case the quarter hour turns before the job reads the clock.
    const time = (ms: number) => {
      const t = new Date(now.getTime() + ms + 5.5 * 3_600_000);
      const quarter = Math.floor(t.getUTCMinutes() / 15) * 15;
      return `${String(t.getUTCHours()).padStart(2, '0')}:${String(quarter).padStart(2, '0')}`;
    };
    const [a, b] = await h.db.select({ id: schema.users.id }).from(schema.users);
    await h.db.insert(schema.notificationPrefs).values([
      { userId: a!.id, dailyTime: time(0) },
      { userId: b!.id, dailyTime: time(15 * 60_000) },
    ]);
  }

  it.each([
    'nudges',
    'coins',
    'weekly-checkin',
    'coin-expiry',
    'cycle-close',
    'bill-reminders',
    'notifications-dispatch',
  ] as const)('%s exits 1 when a push failed, so it runs again', async (job) => {
    await everythingDue();
    await h.pool.query(`
      create or replace function test_refuse() returns trigger language plpgsql as
        $$ begin raise exception 'refused'; end $$;
      create trigger test_refuse before insert or update on notifications for each row
        execute function test_refuse();`);
    // The job itself finishes: only the exit code says that somebody was left out.
    expect(await runJob(job)).toBe(0);
    expect(process.exitCode).toBe(1);
  });
});
