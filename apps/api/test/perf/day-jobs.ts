/**
 * Times the jobs `night-jobs.ts` leaves out on the scale database (test/perf/seed.ts): one job a run,
 * so each has its own peak memory. It changes the database, so run them in the order below.
 *   PERF_DATABASE_URL=postgres://… node --import tsx test/perf/day-jobs.ts <job> <connections> [at once]
 * `at once` is the connections unless given (the dispatcher takes more).
 */
import { sql } from 'drizzle-orm';
import { generateCheckins } from '../../src/modules/checkins';
import { expireCoins } from '../../src/modules/coins';
import { creditSalaries } from '../../src/modules/cycle-close';
import {
  dispatchDue,
  scheduleBillReminders,
  scheduleCheckinPushes,
  scheduleCoinExpiryPushes,
  scheduleDailyNudges,
} from '../../src/modules/notifications';
import { TestPushSender } from '../../src/modules/notifications/push';
import { eraseWithdrawnAnalytics } from '../../src/modules/privacy/analytics-withdrawal';
import { eraseDueAccounts } from '../../src/modules/privacy/erasure';
import { runExports } from '../../src/modules/privacy/export-service';
import { purgeExpired, purgeKeptRecords, purgeLeftStaff } from '../../src/modules/privacy/purge';
import { FakeExportStore } from '../support/export-store';
import { connect } from './connect';

/** Made up: about what a call to Expo or PostHog takes. */
const PROVIDER_MS = 150;
const provider = () => new Promise<void>((done) => setTimeout(done, PROVIDER_MS));

const [job, connections = '2', atOnceArg] = process.argv.slice(2);
const atOnce = Number(atOnceArg ?? connections);
const { db, pool, clock, jobDeps } = connect(undefined, Number(connections));

/** Each job's time (IST), what must be there first, and the work. */
const JOBS: Record<
  string,
  { at: string; prepare?: () => Promise<unknown>; run: () => Promise<object> }
> = {
  // The default reminder time on a day nobody has logged yet: the seed ends the evening before.
  nudges: { at: '2027-01-01T21:00', run: () => scheduleDailyNudges(jobDeps, atOnce) },
  'notifications-dispatch': {
    at: '2027-01-01T21:05',
    prepare: async () => {
      await db.execute(sql`update devices set expo_push_token = 'ExponentPushToken[' || id || ']'
        where active and expo_push_token is null`);
      await db.execute(sql`insert into consents (user_id, type, status, document_version, locale, actor, surface)
        select user_id, 'reminders', 'granted', document_version, locale, actor, surface from consents c
        where type = 'terms_privacy' and not exists
          (select from consents r where r.user_id = c.user_id and r.type = 'reminders')`);
    },
    run: () => {
      const push = new TestPushSender('test');
      const send = push.send.bind(push);
      push.send = async (messages) => (await provider(), send(messages));
      return dispatchDue({ ...jobDeps, push }, atOnce);
    },
  },
  'salary-credit': { at: '2027-01-01T00:05', run: () => creditSalaries(jobDeps, atOnce) },
  'bill-reminders': { at: '2027-01-01T10:00', run: () => scheduleBillReminders(jobDeps, atOnce) },
  'weekly-checkin': {
    at: '2027-01-03T19:00',
    run: async () => ({
      ...(await generateCheckins(jobDeps, atOnce)),
      pushes: await scheduleCheckinPushes(jobDeps, atOnce),
    }),
  },
  // A full batch of each: 100 accounts, 100 exports, 200 analytics withdrawals.
  'privacy-requests': {
    at: '2027-01-01T02:00',
    prepare: async () => {
      await db.execute(sql`insert into privacy_requests (user_id, kind, status, due_at)
        select id, 'delete', 'scheduled', '2026-12-31' from users order by id limit 100`);
      await db.execute(sql`insert into privacy_requests (user_id, kind, status, due_at)
        select id, 'export', 'queued', '2027-01-04' from users order by id desc limit 100`);
      await db.execute(sql`insert into consents (user_id, type, status, document_version, locale, actor, surface)
        select user_id, 'analytics', 'withdrawn', document_version, locale, actor, surface from consents
        where type = 'terms_privacy' order by user_id desc limit 200`);
    },
    run: async () => {
      const deps = { ...jobDeps, exportStore: new FakeExportStore(), analyticsEraser: provider };
      const steps: Record<string, unknown> = {};
      const step = async (name: string, work: () => Promise<unknown>) => {
        const from = performance.now();
        const result = await work();
        steps[name] = [`${((performance.now() - from) / 1000).toFixed(1)} s`, result];
      };
      await step('erase', () => eraseDueAccounts(deps));
      await step('exports', () => runExports(deps));
      await step('analytics', () => eraseWithdrawnAnalytics(deps));
      await step('purge', () => purgeExpired(deps));
      await step('kept', () => purgeKeptRecords(deps));
      await step('staff', () => purgeLeftStaff(deps));
      return steps;
    },
  },
  // The first Monday a year after the seed's first coins (12 closed cycles): a week's coins run out
  // for two members in three. The nights before it come first, as the job would have run on them.
  'coin-expiry': {
    at: '2027-01-04T02:00',
    prepare: () => {
      clock.set('2027-01-03T02:00:00+05:30');
      return expireCoins(jobDeps, atOnce);
    },
    run: async () => ({
      ...(await expireCoins(jobDeps, atOnce)),
      pushes: await scheduleCoinExpiryPushes(jobDeps, atOnce),
    }),
  },
};

const chosen = JOBS[job ?? ''];
if (!chosen) throw new Error(`job must be one of ${Object.keys(JOBS).join(', ')}`);
await chosen.prepare?.();
clock.set(`${chosen.at}:00+05:30`);
let busy = 0;
let rss = 0;
pool.on('acquire', () => (busy = Math.max(busy, pool.totalCount - pool.idleCount)));
const sample = setInterval(() => (rss = Math.max(rss, process.memoryUsage().rss)), 200);
const cpu = process.cpuUsage();
const from = performance.now();
const result = await chosen.run();
const seconds = (performance.now() - from) / 1000;
const { user, system } = process.cpuUsage(cpu);
clearInterval(sample);
console.warn(
  `${job}, ${atOnce} at once on ${connections} connections: ${seconds.toFixed(0)} s, ` +
    `${((user + system) / 1e4 / seconds).toFixed(0)}% of a core, ${busy} connections busy at most, ` +
    `${(rss / 2 ** 20).toFixed(0)} MB, ${JSON.stringify(result)}`,
);
await pool.end();
