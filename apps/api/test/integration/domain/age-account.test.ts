import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { useHarness } from '../../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs, the nightly's aged-account stages, run as the nightly runs it: its
// SQL on the real schema, then what the api answers, which is what the flows (tag `aged`) look for.
const h = useHarness();
const FIXTURE = fileURLToPath(
  new URL('../../../../../e2e/fixtures/age-account.mjs', import.meta.url),
);
const DAY = 86_400_000;

async function age(stage: string, phone: string) {
  const out = execFileSync(process.execPath, [FIXTURE, stage, phone], {
    encoding: 'utf8',
    env: { ...process.env, PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY },
  });
  await h.db.execute(sql.raw(out));
}

/** J2's user as the aged phase finds them: quiz, tracker, a spend today and a freeze bought today. */
async function nightlyUser() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, { self: 'no', family: 0 });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  const [coins] = await h.db
    .insert(schema.coinLedger)
    .values({
      userId: u.id,
      type: 'spend',
      reason: 'streak_freeze',
      coins: -50,
      on: istDay(h.clock.now()),
      createdAt: h.clock.now(),
    })
    .returning();
  await h.db
    .insert(schema.streakFreezes)
    .values({ userId: u.id, coinEntryId: coins!.id, purchasedAt: h.clock.now() });
  return u;
}

const daysAgo = (n: number) => addDays(istDay(h.clock.now()) as LocalDate, -n);

describe('age-account.mjs: the stages the aged flows need', () => {
  it('held-referral: 100 coins held, listed as pending and out of the balance', async () => {
    const u = await nightlyUser();
    await newUser(h); // any other account of the run stands in for the friend
    const before = (await u.as('GET', '/coins')).body.balance;

    await age('held-referral', u.phone);

    const { items } = (await u.as('GET', '/coins/pending')).body;
    expect(items).toEqual([expect.objectContaining({ reason: 'referral', coins: 100 })]);
    const coins = (await u.as('GET', '/coins')).body;
    expect(coins).toMatchObject({ balance: before, pendingCoins: 100 });
  });

  it('held-referral: no other account to be the friend is an error, not a silent no-op', async () => {
    const u = await nightlyUser();
    const failure = await age('held-referral', u.phone).then(
      () => null,
      (e: Error) => String(e.cause ?? e),
    );
    expect(failure).toContain('No other account');
  });

  it('freeze-used: the missed day used the freeze and the streak carried on', async () => {
    const u = await nightlyUser();
    await age('tracker-day-10', u.phone);
    await age('week-logged', u.phone);
    expect((await u.as('GET', '/streak')).body).toMatchObject({ current: 8, freezesHeld: 1 });

    await age('freeze-used', u.phone);

    const streak = (await u.as('GET', '/streak')).body;
    expect(streak).toMatchObject({ current: 7, freezesHeld: 0 });
    const states = new Map(
      streak.days.map((d: { date: string; state: string }) => [d.date, d.state]),
    );
    expect(states.get(daysAgo(2))).toBe('frozen');
    expect(states.get(daysAgo(1))).toBe('logged');
  });

  it('money-type: after the closed month’s flows, the open cycle has a type: Foodie', async () => {
    const u = await nightlyUser();
    await age('tracker-day-10', u.phone);
    await age('week-logged', u.phone);
    await age('salary-day', u.phone);
    await creditSalaries(h.deps);
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
    expect((await u.as('GET', '/insights/money-type')).body.current).toMatchObject({
      status: 'locked',
    });
    await age('freeze-used', u.phone);

    await age('money-type', u.phone);

    const { current } = (await u.as('GET', '/insights/money-type')).body;
    expect(current).toMatchObject({ status: 'ready', type: 'foodie', soFar: true });
    // The screens around it still load on the moved cycle.
    for (const path of ['/insights/summary', '/tracker/summary', '/plan/current'])
      expect((await u.as('GET', path)).status, path).toBe(200);
    const [open] = await h.db
      .select()
      .from(schema.monthlyPlans)
      .where(eq(schema.monthlyPlans.userId, u.id));
    expect(open).toMatchObject({ status: 'open', cycleStart: daysAgo(20) });
    expect(Date.parse(open!.cycleEnd) - Date.now()).toBeGreaterThan(DAY);
  });
});
