/**
 * Times the `cycle-close` and `coins` jobs on the scale database (test/perf/seed.ts), for the night
 * of 1 January.
 *   PERF_DATABASE_URL=postgres://… node --import tsx test/perf/night-jobs.ts <at once> [members]
 * With [members] each does only that many of those still to do, to compare settings on one seed.
 */
import {
  closeCycle,
  closeCycles,
  creditSalaries,
  salaryDayUsers,
} from '../../src/modules/cycle-close';
import { scheduleMoneyTypePushes, scheduleSalaryDayPushes } from '../../src/modules/notifications';
import { closeAllStreaks, closeRecentDays } from '../../src/modules/streaks';
import { eachUser, getTrackerRow, istToday } from '../../src/modules/tracker';
import { connect, CYCLE_CLOSE_AT } from './connect';

const COINS_AT = '2026-12-31T19:30:00.000Z'; // 01:00 IST
const [atOnce = 1, members] = process.argv.slice(2).map(Number);
const { pool, clock, jobDeps } = connect(CYCLE_CLOSE_AT, atOnce);
const today = istToday(jobDeps.clock);

async function timed(what: string, run: () => Promise<{ n: number }>) {
  const cpu = process.cpuUsage();
  const from = performance.now();
  const { n, ...rest } = await run();
  const seconds = (performance.now() - from) / 1000;
  const { user, system } = process.cpuUsage(cpu);
  console.warn(
    `${what}, ${atOnce} at once: ${n} members in ${seconds.toFixed(0)} s, ` +
      `${((seconds * 1000) / n).toFixed(1)} ms each, ` +
      `${((user + system) / 1e4 / seconds).toFixed(0)}% of a core, ` +
      `${(process.memoryUsage().rss / 2 ** 20).toFixed(0)} MB ${JSON.stringify(rest)}`,
  );
}

if (members) {
  const { rows } = await pool.query<{ user_id: string }>(
    'select user_id from monthly_summaries where cycle_end = $1::date - 1',
    [today],
  );
  const done = new Set(rows.map((r) => r.user_id));
  const ids = (await salaryDayUsers(jobDeps.db, today)).filter((id) => !done.has(id));
  await timed('Part of cycle close', async () => {
    const failed = await eachUser(
      jobDeps,
      'cycle-close',
      ids.slice(0, members),
      async (tx, userId) => closeCycle(tx, jobDeps, (await getTrackerRow(tx, userId))!, today),
      undefined,
      atOnce,
    );
    return { n: members, ...failed };
  });
  clock.set(COINS_AT);
  const behind = await pool.query<{ user_id: string }>(
    'select user_id from streaks where last_closed_day < $1::date - 1 order by 1 limit $2',
    [today, members],
  );
  await timed('Part of coins', async () => {
    const failed = await eachUser(
      jobDeps,
      'coins',
      behind.rows.map((r) => r.user_id),
      (tx, userId) => closeRecentDays(tx, jobDeps, userId),
      undefined,
      atOnce,
    );
    return { n: behind.rows.length, ...failed };
  });
} else {
  await timed('Salary credit', async () => {
    const s = await creditSalaries(jobDeps);
    return { n: s.credited + s.skipped + s.notDue, ...s };
  });
  await timed('Cycle close', async () => {
    const s = await closeCycles(jobDeps, atOnce);
    return { n: s.closed + s.alreadyClosed + s.notTracked, ...s };
  });
  await timed('Salary-day pushes', async () => {
    const s = await scheduleSalaryDayPushes(jobDeps, atOnce);
    return { n: s.scheduled, ...s };
  });
  clock.set(COINS_AT);
  await timed('Coins', async () => {
    const s = await closeAllStreaks(jobDeps, atOnce);
    return { n: s.users, ...s };
  });
  await timed('Money-type pushes', async () => {
    const s = await scheduleMoneyTypePushes(jobDeps, atOnce);
    return { n: s.scheduled, ...s };
  });
}
await pool.end();
