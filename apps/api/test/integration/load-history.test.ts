import {
  getAssessment,
  getBucketYear,
  getCoins,
  getCurrentCheckin,
  getCurrentPlan,
  getInsightsSummary,
  getMonthlyRead,
  getStreak,
  getTodayInsight,
  getTrackerSummary,
  listBills,
  listCoinHistory,
  listCycles,
  listGoals,
  pullEntries,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { count, eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { seedHistory } from '../../src/modules/loadtest/history';
import { seedLoadUsers, seedPhone } from '../../src/modules/loadtest/seed';
import { expectContract, useHarness } from '../support/harness';
import { assertNoScoreNames } from './domain/helpers';

// The 10,000-user load data (WS9 M2 item 7; testing.md §2.5), checked on a few users.
const h = useHarness();

/** Every seeded row a user's history is made of, without what the database numbers or encrypts. */
async function rowsNow() {
  const dump = async (table: string, drop = '') =>
    (
      await h.pool.query<{ r: unknown }>(
        `select to_jsonb(t) ${drop} as r from ${table} t order by to_jsonb(t)::text collate "C"`,
      )
    ).rows.map((x) => x.r);
  return {
    users: await dump('users', `- 'phone_enc'`),
    entries: (await dump('entries', `- 'change_seq'`)).sort(),
    syncEvents: await dump('sync_events', `- 'change_seq'`),
    goals: await dump('goals'),
    deposits: await dump('goal_deposits'),
    checkins: await dump('weekly_checkins'),
    coins: await dump('coin_ledger'),
    plans: await dump('monthly_plans'),
    summaries: await dump('monthly_summaries'),
  };
}

const total = async (table: Parameters<ReturnType<typeof h.db.select>['from']>[0]) => {
  const [row] = await h.db.select({ n: count() }).from(table);
  return row!.n;
};

describe('load-test history seed', () => {
  it('makes users with months of entries, goals, deposits, check-ins and coins', async () => {
    const res = await seedHistory(h.deps, { users: 40, seed: 7 });
    expect(res.users).toBe(40);
    expect(await total(schema.users)).toBe(40);
    expect(await total(schema.trackerProfiles)).toBe(40);
    expect(res.entries).toBe(await total(schema.entries));

    const per = await h.pool.query<{ n: number; months: number }>(
      `select count(*)::int n, count(distinct date_trunc('month', entry_date))::int months
         from entries group by user_id order by n`,
    );
    expect(per.rows).toHaveLength(40);
    expect(per.rows.every((r) => r.n >= 40 && r.months >= 4)).toBe(true);
    // 1 user in 20 is heavy: the 1,000-entry user the app is profiled with.
    expect(per.rows.at(-1)!.n).toBeGreaterThan(900);
    expect(per.rows.filter((r) => r.n > 900)).toHaveLength(2);

    for (const table of [schema.goalDeposits, schema.weeklyCheckins, schema.coinLedger]) {
      const [row] = await h.db.select({ n: sql<number>`count(distinct user_id)::int` }).from(table);
      expect(row!.n).toBeGreaterThan(20);
    }
  });

  it('gives the same rows for the same seed and other rows for another', async () => {
    await seedHistory(h.deps, { users: 6, seed: 7 });
    const first = await rowsNow();
    const clear = () => h.pool.query('truncate users cascade');
    await clear();
    await seedHistory(h.deps, { users: 6, seed: 7 });
    expect(await rowsNow()).toEqual(first);
    await clear();
    await seedHistory(h.deps, { users: 6, seed: 8 });
    expect((await rowsNow()).entries).not.toEqual(first.entries);
  });

  it('holds synthetic data only: unusable numbers, no names or emails', async () => {
    await seedHistory(h.deps, { users: 3, seed: 7 });
    const users = await h.db.select().from(schema.users);
    const phones = users.map((u) => h.deps.phoneCipher.decrypt(u.phoneEnc)).sort();
    expect(phones).toEqual([seedPhone(1), seedPhone(2), seedPhone(3)]);
    for (const u of users) expect([u.name, u.email]).toEqual([null, null]);
  });

  it('is consistent: whole paise, sums that agree, one open plan, no future rows', async () => {
    await seedHistory(h.deps, { users: 40, seed: 7 });
    const bad = async (q: string) => (await h.pool.query(q)).rows;
    expect(
      await bad(`select s.user_id, s.cycle_start from monthly_summaries s
        left join entries e on e.user_id = s.user_id and e.type = 'expense' and not e.deleted
          and e.entry_date between s.cycle_start and s.cycle_end
        group by s.id having s.spent_paise <> coalesce(sum(e.amount_paise), 0)`),
    ).toEqual([]);
    expect(
      await bad(`select d.id from goal_deposits d left join entries e
        on e.goal_deposit_id = d.id and e.amount_paise = d.amount_paise where e.id is null`),
    ).toEqual([]);
    expect(
      await bad(`select user_id from monthly_plans where status = 'open'
        group by user_id having count(*) <> 1`),
    ).toEqual([]);
    expect(await bad(`select id from entries where entry_date > '2026-12-06'`)).toEqual([]);
    expect(await bad(`select id from entries where received_at > '2026-12-06T04:30:00Z'`)).toEqual(
      [],
    );
    // A goal's money never passes its target, so its status and milestones stay true.
    expect(
      await bad(`select g.id from goals g join goal_deposits d on d.goal_id = g.id
        group by g.id having g.opening_paise + sum(d.amount_paise) >= g.target_paise`),
    ).toEqual([]);
  });

  it('answers every signed-in route in the load mix with a valid body', async () => {
    await seedHistory(h.deps, { users: 20, seed: 7 });
    const tokens = await seedLoadUsers(h.deps, 20);
    expect(await total(schema.users)).toBe(20);
    // User 20 is the heavy one; 1 and 2 are ordinary.
    for (const i of [0, 1, 19]) {
      const token = tokens[i]!.accessToken;
      for (const [path, route] of [
        ['/tracker/summary', getTrackerSummary],
        ['/entries', pullEntries],
        ['/insights/today', getTodayInsight],
        ['/insights/summary', getInsightsSummary],
        ['/insights/year', getBucketYear],
        ['/insights/monthly-read', getMonthlyRead],
        ['/goals', listGoals],
        ['/coins', getCoins],
        ['/coins/history', listCoinHistory],
        ['/streak', getStreak],
        ['/bills', listBills],
        ['/cycles', listCycles],
        ['/plan/current', getCurrentPlan],
        ['/assessment', getAssessment],
        ['/checkins/current', getCurrentCheckin],
      ] as const) {
        const res = await h.call('GET', path, { token });
        expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBe(200);
        expectContract(res, route, 200);
        assertNoScoreNames(res.body);
      }
      const { body } = await h.call('GET', '/cycles', { token });
      expect(body.cycles.length).toBeGreaterThanOrEqual(5);
      const closed = await h.call('GET', `/insights/monthly-read?cycle=${body.cycles[1].start}`, {
        token,
      });
      expectContract(closed, getMonthlyRead, 200);
    }
  });

  it('can put every user on one salary day, for the cycle-close run', async () => {
    await seedHistory(h.deps, { users: 5, seed: 7, salaryDay: 7 });
    const rows = await h.db
      .select()
      .from(schema.trackerProfiles)
      .where(eq(schema.trackerProfiles.salaryDay, 7));
    expect(rows).toHaveLength(5);
  });

  it('refuses a database that already has users, and prod', async () => {
    await seedHistory(h.deps, { users: 1, seed: 7 });
    await expect(seedHistory(h.deps, { users: 1, seed: 7 })).rejects.toThrow(/empty/);
    const prod = { ...h.deps, config: { ...h.deps.config, appEnv: 'prod' as const } };
    await expect(seedHistory(prod, { users: 1, seed: 7 })).rejects.toThrow(/prod/);
  });

  it('takes whole numbers only', async () => {
    for (const bad of [{ users: 0 }, { users: 1.5 }, { users: NaN }, { seed: NaN }]) {
      await expect(seedHistory(h.deps, { users: 1, seed: 7, ...bad })).rejects.toThrow(/whole/);
    }
    await expect(seedHistory(h.deps, { users: 1, seed: 7, salaryDay: 32 })).rejects.toThrow(
      /1 to 31/,
    );
  });
});
