import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { closeAllStreaks } from '../../../src/modules/streaks';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { expireCoins } from '../../../src/modules/coins';
import { generateCheckins } from '../../../src/modules/checkins';
import { useHarness } from '../../support/harness';
import { ev, expense, insertEntry, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// A salary date comes once a month and these jobs only take the users due today, so one user whose
// row can't be written must not stop the run for everyone after them.
const h = useHarness();

/** Three tracker users; the jobs take them in id order, so the first is the one that breaks. */
async function threeUsers(salaryDay = 7) {
  const all = [];
  for (let i = 0; i < 3; i++) {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u, { salaryDay });
    all.push(u);
  }
  return all.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Makes the database refuse one user's rows in a table until the test ends. */
async function refuseWrites(table: string, userId: string) {
  await h.pool.query(`
    create or replace function test_refuse() returns trigger language plpgsql as
      $$ begin raise exception 'refused'; end $$;
    create trigger test_refuse before insert or update on ${table} for each row
      when (new.user_id = '${userId}') execute function test_refuse();`);
}
afterEach(async () => {
  await h.pool.query('drop function if exists test_refuse cascade');
});

const loggedFailure = (userId: string) =>
  h.logs.lines
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .filter((l) => l.code === 'job_user_failed' && l.user_id === userId);

describe('one user failing in a scheduled job', () => {
  it('cycle-close still closes the others, says how many failed, and a re-run finishes', async () => {
    const [bad, ...others] = await threeUsers();
    h.clock.set('2026-12-07T00:10:00+05:30');
    await refuseWrites('monthly_summaries', bad!.id);
    expect(await closeCycles(h.deps)).toEqual({
      closed: 2,
      alreadyClosed: 0,
      notTracked: 0,
      failed: 1,
    });
    const closed = await h.db.select().from(schema.monthlySummaries);
    expect(closed.map((s) => s.userId).sort()).toEqual(others.map((u) => u.id));
    expect(loggedFailure(bad!.id)).toHaveLength(1);
    // Nothing of the failed user's close is kept.
    const paid = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.userId, bad!.id));
    expect(paid.filter((c) => c.awardKey?.startsWith('balance_fresh'))).toHaveLength(0);

    await h.pool.query('drop function test_refuse cascade');
    expect(await closeCycles(h.deps)).toEqual({ closed: 1, alreadyClosed: 2, notTracked: 0 });
  });

  it('salary-credit still credits the others', async () => {
    const [bad, ...others] = await threeUsers();
    for (const u of [bad!, ...others]) {
      await insertEntry(h, u.id, { amountPaise: rs(100), entryDate: '2026-12-06' });
    }
    h.clock.set('2026-12-07T00:05:00+05:30');
    await refuseWrites('entries', bad!.id);
    expect(await creditSalaries(h.deps)).toEqual({ credited: 2, skipped: 0, notDue: 0, failed: 1 });
    expect(loggedFailure(bad!.id)).toHaveLength(1);
  });

  it('coins still closes the others’ streak days', async () => {
    const all = await threeUsers();
    const [bad, ...others] = all;
    for (const u of all) await push(h, u, [ev.create(h, expense(h, rs(100)))]);
    h.clock.set('2026-12-07T01:00:00+05:30');
    await refuseWrites('streak_days', bad!.id);
    expect(await closeAllStreaks(h.deps)).toEqual({ users: 3, failed: 1 });
    const days = await h.db.select().from(schema.streakDays);
    expect([...new Set(days.map((d) => d.userId))].sort()).toEqual(others.map((u) => u.id));
  });

  it('coin-expiry still expires the others’ coins', async () => {
    const [bad, ...others] = await threeUsers(); // +50 coins each
    await h.db.update(schema.coinLedger).set({ expiresOn: '2026-12-06' });
    await refuseWrites('coin_ledger', bad!.id);
    expect(await expireCoins(h.deps)).toMatchObject({ users: 3, failed: 1 });
    const gone = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.type, 'expire'));
    expect([...new Set(gone.map((c) => c.userId))].sort()).toEqual(others.map((u) => u.id));
  });

  it('weekly-checkin still makes the others’ check-ins', async () => {
    const all = await threeUsers();
    // The job is for users who have had a first check-in.
    await h.db.insert(schema.weeklyCheckins).values(
      all.map((u) => ({
        userId: u.id,
        weekEnding: '2026-12-06',
        first: true,
        cards: [],
        availableAt: h.clock.now(),
        availableUntil: h.clock.now(),
      })),
    );
    h.clock.set('2026-12-13T19:00:00+05:30');
    await refuseWrites('weekly_checkins', all[0]!.id);
    expect(await generateCheckins(h.deps)).toEqual({ created: 2, skipped: 0, failed: 1 });
  });
});
