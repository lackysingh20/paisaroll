import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { TransactionRollbackError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';
import type { Db } from '../../../src/core/db';
import { closeCycles } from '../../../src/modules/cycle-close';
import { seedHistory } from '../../../src/modules/loadtest/history';
import {
  scheduleMoneyTypePushes,
  scheduleSalaryDayPushes,
} from '../../../src/modules/notifications';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { eachUser } from '../../../src/modules/tracker';
import { useHarness } from '../../support/harness';

const h = useHarness();

/** Ids and sequence numbers made in the run differ between any two runs. */
const MADE_IN_RUN = ['id', 'assessment_id', 'change_seq', 'reverses_id'];

/** Every row the two jobs could write, without what no two runs share. */
async function everything(db: Db) {
  const out: Record<string, string[]> = {};
  for (const table of [
    schema.trackerProfiles,
    schema.entries,
    schema.monthlyPlans,
    schema.monthlySummaries,
    schema.assessments,
    schema.coinLedger,
    schema.userBadges,
    schema.streaks,
    schema.streakDays,
    schema.notifications,
  ]) {
    const { rows } = await db.execute<{ name: string; row: string }>(
      sql`select tableoid::regclass::text as name, (to_jsonb(t) - ${sql.raw(
        `array[${MADE_IN_RUN.map((k) => `'${k}'`).join(', ')}]`,
      )})::text as row from ${table} t order by 2`,
    );
    out[rows[0]?.name ?? 'empty'] = rows.map((r) => r.row);
  }
  return out;
}

/** The two jobs that take every member due: `cycle-close`, then `coins`. */
async function closeAndPush(db: Db, atOnce?: number) {
  const deps = { ...h.deps, db };
  h.clock.set('2027-01-01T00:10:00+05:30');
  return {
    closed: await closeCycles(deps, atOnce),
    pushes: await scheduleSalaryDayPushes(deps, atOnce),
    streaks: (h.clock.set('2027-01-01T01:00:00+05:30'), await closeAllStreaks(deps, atOnce)),
    moneyTypes: await scheduleMoneyTypePushes(deps, atOnce),
    rows: await everything(db),
  };
}

describe('cycle close and coins with several users at once', () => {
  it('leaves exactly the same rows as one user at a time', async () => {
    h.clock.set('2026-12-20T12:00:00+05:30');
    await seedHistory(h.deps, { users: 12, seed: 5, salaryDay: 1 });

    const before = await everything(h.db);
    let single: Awaited<ReturnType<typeof closeAndPush>> | undefined;
    await h.db
      .transaction(async (tx) => {
        single = await closeAndPush(tx as unknown as Db);
        tx.rollback();
      })
      .catch((err: unknown) => {
        if (!(err instanceof TransactionRollbackError)) throw err;
      });
    expect(await everything(h.db)).toEqual(before);

    const batched = await closeAndPush(h.db, 4);
    expect(batched.closed).toEqual({ closed: 12, alreadyClosed: 0, notTracked: 0 });
    expect(batched).toEqual(single);
    expect(batched.streaks).toEqual({ users: 12 });
    expect(batched.rows).not.toEqual(before);
  });
});

describe('eachUser with several users at once', () => {
  const ids = Array.from(
    { length: 9 },
    (_, i) => `00000000-0000-4000-8000-00000000000${i}` as string,
  );

  it('keeps that many going, never more, and takes every user once', async () => {
    let going = 0;
    let most = 0;
    const seen: string[] = [];
    await eachUser(
      h.deps,
      'test',
      ids,
      async (_tx, userId) => {
        most = Math.max(most, ++going);
        await new Promise((done) => setTimeout(done, 20));
        going -= 1;
        seen.push(userId);
      },
      undefined,
      3,
    );
    expect(most).toBe(3);
    expect(seen.sort()).toEqual(ids);
  });

  it('counts a failed user and goes on with the rest', async () => {
    const done: string[] = [];
    const failed = await eachUser(
      h.deps,
      'test',
      ids,
      async (_tx, userId) => {
        if (userId === ids[1]) throw new Error('no');
        return userId;
      },
      (userId) => done.push(userId),
      3,
    );
    expect(failed).toEqual({ failed: 1 });
    expect(done.sort()).toEqual(ids.filter((id) => id !== ids[1]));
  });
});
