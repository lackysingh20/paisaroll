import { createGoalDeposit } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq, sql } from 'drizzle-orm';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { TEST_ENV } from '../../support/config';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

// e2e/fixtures/age-account.mjs, stage `goal-31-days`, run as the nightly runs it: its SQL on the real
// schema, then the deposit and the delete that j16-goal-coins/ makes on the phone.
const h = useHarness();
const FIXTURE = fileURLToPath(
  new URL('../../../../../e2e/fixtures/age-account.mjs', import.meta.url),
);

type User = Awaited<ReturnType<typeof newUser>>;

async function age(stage: string, u: User) {
  const out = execFileSync(process.execPath, [FIXTURE, stage, u.phone], {
    encoding: 'utf8',
    env: { ...process.env, PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY },
  });
  await h.db.execute(sql.raw(out));
}

/** J2's user where the nightly runs the stage: after the A Grade month has closed. */
async function agedUser() {
  h.clock.set(new Date().toISOString()); // the fixture's SQL uses the database's own now()
  const u = await newUser(h);
  await takeQuiz(u, { self: 'no', family: 0 });
  await setUpTracker(u);
  await push(h, u, [ev.create(h, expense(h, rs(250)))]);
  await age('a-grade', u);
  await creditSalaries(h.deps);
  expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
  return u;
}

const tripOf = async (u: User) => {
  const { goals } = (await u.as('GET', '/goals')).body;
  return goals.find((g: { tile: string }) => g.tile === 'trip');
};

const deposit = (u: User, goalId: string, rupees: number) =>
  u.as(
    'POST',
    `/goals/${goalId}/deposits`,
    { direction: 'deposit', amountPaise: rs(rupees), depositDate: istDay(h.clock.now()) },
    { 'idempotency-key': randomUUID() },
  );

const goalCoins = async (u: User) =>
  (
    await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.userId, u.id))
      .orderBy(schema.coinLedger.createdAt, schema.coinLedger.id)
  )
    .filter((r) => r.reason === 'goal_achieved' || r.type === 'reverse')
    .map((r) => ({ coins: r.coins, detail: r.detail }));

describe('age-account.mjs: goal-31-days (J16 step 5)', () => {
  it('a Trip goal at ₹1,500 of ₹2,000: ₹500 more earns the +250 coins and nothing else', async () => {
    const u = await agedUser();

    await age('goal-31-days', u);

    const trip = await tripOf(u);
    expect(trip).toMatchObject({ savedPaise: rs(1_500), targetPaise: rs(2_000), status: 'active' });
    expect(await goalCoins(u)).toEqual([]);
    const res = await deposit(u, trip.id, 500);
    expectContract(res, createGoalDeposit, 201);
    expect(res.body).toMatchObject({ milestonesCrossed: [100], coinsAwarded: 250 });
  });

  it('deleting the reached goal takes the 250 back', async () => {
    const u = await agedUser();
    await age('goal-31-days', u);
    const trip = await tripOf(u);
    const before = (await u.as('GET', '/coins')).body.balance;
    await deposit(u, trip.id, 500);
    expect((await u.as('GET', '/coins')).body.balance).toBe(before + 250);

    expect((await u.as('DELETE', `/goals/${trip.id}`)).status).toBe(204);

    expect(await goalCoins(u)).toEqual([
      { coins: 250, detail: null },
      { coins: -250, detail: 'goal_deleted' },
    ]);
    expect((await u.as('GET', '/coins')).body.balance).toBe(before);
  });

  it('the goal’s 31 days are what earns them: dated today, the same deposit pays nothing', async () => {
    const u = await agedUser();
    await age('goal-31-days', u);
    const trip = await tripOf(u);
    await h.db
      .update(schema.goals)
      .set({ createdAt: h.clock.now() })
      .where(and(eq(schema.goals.userId, u.id), eq(schema.goals.id, trip.id)));
    expect((await deposit(u, trip.id, 500)).body.coinsAwarded).toBe(0);
  });

  it('its three deposits are in the money history and in the entries, as the api writes them', async () => {
    const u = await agedUser();
    await age('goal-31-days', u);
    const trip = await tripOf(u);
    const { deposits } = (await u.as('GET', `/goals/${trip.id}/deposits`)).body;
    expect(deposits).toHaveLength(3);
    const rows = await h.db
      .select()
      .from(schema.entries)
      .where(and(eq(schema.entries.userId, u.id), eq(schema.entries.type, 'goal_deposit')));
    expect(rows.map((r) => [r.goalDepositId, r.entryDate]).sort()).toEqual(
      deposits.map((d: { id: string; depositDate: string }) => [d.id, d.depositDate]).sort(),
    );
  });

  it('no-tracker, which the nightly runs next, and the screens still work after it', async () => {
    const u = await agedUser();
    await age('goal-31-days', u);
    await u.as('DELETE', `/goals/${(await tripOf(u)).id}`);
    for (const path of ['/insights/summary', '/tracker/summary', '/plan/current', '/streak'])
      expect((await u.as('GET', path)).status, path).toBe(200);
    await age('no-tracker', u);
    expect((await setUpTracker(u)).status).toBe(200);
  });
});
