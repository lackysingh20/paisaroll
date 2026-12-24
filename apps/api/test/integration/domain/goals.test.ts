import {
  createGoal,
  createGoalDeposit,
  deleteGoal,
  getAssessment,
  listGoalDeposits,
  listGoals,
  pullEntries,
  updateGoal,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
const DAY = 86_400_000;

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u); // +50 coins
  return u;
}

const custom = (extra: Record<string, unknown> = {}) => ({
  kind: 'custom',
  tile: 'new_phone',
  name: 'New phone',
  targetPaise: rs(15_000),
  targetDate: '2027-06-06',
  ...extra,
});

async function newGoal(u: User, body: Record<string, unknown> = custom()) {
  const res = await u.as('POST', '/goals', body);
  expectContract(res, createGoal, 201);
  return res.body;
}

const today = () => istDay(h.clock.now());

function deposit(
  u: User,
  goalId: string,
  rupees: number,
  opts: { direction?: string; date?: string; key?: string } = {},
) {
  return u.as(
    'POST',
    `/goals/${goalId}/deposits`,
    {
      direction: opts.direction ?? 'deposit',
      amountPaise: rs(rupees),
      depositDate: opts.date ?? today(),
    },
    { 'idempotency-key': opts.key ?? randomUUID() },
  );
}

async function depositOk(u: User, goalId: string, rupees: number) {
  const res = await deposit(u, goalId, rupees);
  expectContract(res, createGoalDeposit, 201);
  return res.body;
}

const ledger = (userId: string) =>
  h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, userId));

async function nextDay(u: User, days = 1) {
  h.clock.advance(days * DAY);
  await u.renew();
}

describe('custom goals (PRD §7.4, §7.6)', () => {
  it('works out the monthly and daily amounts; the first goal earns +25 once (AC 1)', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u);
    expect(goal).toMatchObject({
      kind: 'custom',
      tile: 'new_phone',
      targetPaise: rs(15_000),
      savedPaise: 0,
      openingPaise: 0,
      etaMonths: null,
      milestonesReached: [],
      status: 'active',
      achievedAt: null,
    });
    const after = await depositOk(u, goal.id, 6_000);
    expect(after.goal).toMatchObject({
      savedPaise: rs(6_000),
      monthlyTargetPaise: rs(1_500),
      dailyTargetPaise: rs(50),
    });
    await newGoal(u, custom({ tile: 'trip', name: 'Goa trip' }));
    expect((await ledger(u.id)).filter((r) => r.reason === 'first_goal')).toEqual([
      expect.objectContaining({ coins: 25 }),
    ]);

    const list = await u.as('GET', '/goals');
    expectContract(list, listGoals, 200);
    expect(list.body.goals.map((g: { name: string }) => g.name)).toEqual(['New phone', 'Goa trip']);
  });

  it('allows 5 custom goals at a time (AC 2)', async () => {
    const u = await trackedUser();
    for (let i = 0; i < 5; i += 1) await newGoal(u, custom({ name: `Goal ${i + 1}` }));
    const sixth = await u.as('POST', '/goals', custom({ name: 'Goal 6' }));
    expectContract(sixth, createGoal, 409);
    expect(sixth.body.error.code).toBe('goal_limit_reached');
  });

  it('crosses milestones once; coins only for a ₹2,000+ target (rule 4, AC 3)', async () => {
    const u = await trackedUser();
    const small = await newGoal(u, custom({ targetPaise: rs(1_500) }));
    const half = await depositOk(u, small.id, 800);
    expect(half).toMatchObject({ milestonesCrossed: [25, 50], coinsAwarded: 0 });

    const big = await newGoal(u, custom({ targetPaise: rs(4_000), name: 'Bike' }));
    const first = await depositOk(u, big.id, 2_000);
    expect(first).toMatchObject({ milestonesCrossed: [25, 50], coinsAwarded: 50 });
    await depositOk(u, big.id, 1); // crosses nothing
    const out = await deposit(u, big.id, 1_500, { direction: 'withdrawal' });
    expectContract(out, createGoalDeposit, 201);
    const back = await depositOk(u, big.id, 1_500);
    expect(back).toMatchObject({ milestonesCrossed: [], coinsAwarded: 0 });
    expect(back.goal.milestonesReached).toEqual([25, 50]);
  });

  it('takes out only what is saved; dates stay in this cycle (PRD §7.5)', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u);
    await depositOk(u, goal.id, 1_000);
    const tooMuch = await deposit(u, goal.id, 1_001, { direction: 'withdrawal' });
    expectContract(tooMuch, createGoalDeposit, 422);
    expect(tooMuch.body.error.code).toBe('withdrawal_exceeds_saved');
    expectContract(await deposit(u, goal.id, 10, { date: '2026-12-07' }), createGoalDeposit, 400);
    // Owner approval, 2026-12-23 (owner question 6): a deposit dated in the cycle that just closed
    // is taken for 7 days, as entries are (CL 63); 6 Dec is inside that window, so 30 Nov is
    // accepted now and an older cycle is the one refused.
    const old = await deposit(u, goal.id, 10, { date: '2026-10-31' });
    expectContract(old, createGoalDeposit, 409);
    expect(old.body.error.code).toBe('cycle_closed');
    expectContract(await deposit(u, goal.id, 10, { date: '2026-11-30' }), createGoalDeposit, 201);
    expectContract(await deposit(u, goal.id, 10, { date: '2026-12-01' }), createGoalDeposit, 201);
  });

  it('a deposit dated in the cycle just closed is taken until salary day + 6, as entries are (CL 63)', async () => {
    const u = await trackedUser(); // salary day 1; today is 6 December
    const goal = await newGoal(u);
    const late = await deposit(u, goal.id, 100, { date: '2026-11-28' });
    expectContract(late, createGoalDeposit, 201);
    expect(late.body.goal.savedPaise).toBe(rs(100));
    // Taking money out stays in this cycle.
    const out = await deposit(u, goal.id, 10, { direction: 'withdrawal', date: '2026-11-28' });
    expectContract(out, createGoalDeposit, 409);
    expect(out.body.error.code).toBe('cycle_closed');
    // 7 December is salary day + 6, the last day; on the 8th the closed cycle is closed for good.
    await nextDay(u);
    expectContract(await deposit(u, goal.id, 10, { date: '2026-11-29' }), createGoalDeposit, 201);
    await nextDay(u);
    const shut = await deposit(u, goal.id, 10, { date: '2026-11-29' });
    expectContract(shut, createGoalDeposit, 409);
    expect(shut.body.error.code).toBe('cycle_closed');
  });

  // Conflict-log 107 (orchestrator, technical; owner question G5): the app offers 3/6/12 months
  // only (PRD §7.4), and the api refuses a target date in the past.
  it('refuses a custom goal dated before today, on create and on edit', async () => {
    const u = await trackedUser(); // today is 6 December
    expectContract(
      await u.as('POST', '/goals', custom({ targetDate: '2026-12-05' })),
      createGoal,
      400,
    );
    const goal = await newGoal(u, custom({ targetDate: '2026-12-06' }));
    const edit = await u.as('PATCH', `/goals/${goal.id}`, { targetDate: '2026-11-30' });
    expect(edit.status).toBe(400);
    expect((await u.as('PATCH', `/goals/${goal.id}`, { targetDate: '2027-06-06' })).status).toBe(
      200,
    );
  });

  it('answers a retry with the same key once; the key on another body is refused (api.md rule 8)', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u, custom({ targetPaise: rs(4_000) }));
    const key = randomUUID();
    const first = await deposit(u, goal.id, 1_000, { key });
    expectContract(first, createGoalDeposit, 201);
    expect(first.body).toMatchObject({ milestonesCrossed: [25], coinsAwarded: 25 });
    const retry = await deposit(u, goal.id, 1_000, { key });
    expectContract(retry, createGoalDeposit, 201);
    expect(retry.body).toEqual(first.body);
    const other = await deposit(u, goal.id, 999, { key });
    expectContract(other, createGoalDeposit, 409);
    expect(other.body.error.code).toBe('idempotency_key_reused');

    const list = await u.as('GET', `/goals/${goal.id}/deposits`);
    expectContract(list, listGoalDeposits, 200);
    expect(list.body.deposits).toHaveLength(1);
  });

  it('replays each deposit with its own milestones and lists newest first, even within one instant', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u, custom({ targetPaise: rs(4_000) }));
    const key = randomUUID();
    const quiet = await deposit(u, goal.id, 500, { key }); // the clock doesn't move
    expect(quiet.body).toMatchObject({ milestonesCrossed: [], coinsAwarded: 0 });
    expect(await depositOk(u, goal.id, 600)).toMatchObject({ milestonesCrossed: [25] });

    const retry = await deposit(u, goal.id, 500, { key });
    expectContract(retry, createGoalDeposit, 201);
    expect(retry.body).toMatchObject({
      deposit: quiet.body.deposit,
      milestonesCrossed: [],
      coinsAwarded: 0,
    });
    const list = await u.as('GET', `/goals/${goal.id}/deposits`);
    expect(list.body.deposits.map((d: { amountPaise: number }) => d.amountPaise)).toEqual([
      rs(600),
      rs(500),
    ]);
  });

  it('shows each deposit and withdrawal as a read-only goal_deposit entry in the pull', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u);
    await depositOk(u, goal.id, 700);
    await deposit(u, goal.id, 200, { direction: 'withdrawal' });
    const pulled = await u.as('GET', '/entries');
    expectContract(pulled, pullEntries, 200);
    const mine = pulled.body.changes.filter((c: { type?: string }) => c.type === 'goal_deposit');
    expect(mine).toEqual([
      expect.objectContaining({ amountPaise: rs(700), goalId: goal.id, source: 'system' }),
      expect.objectContaining({ amountPaise: -rs(200), goalId: goal.id, source: 'system' }),
    ]);
  });

  it('pays the goal reward only when every check holds, once, with the badge (rule 5, AC 4)', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u, custom({ targetPaise: rs(20_000), targetDate: '2027-12-06' }));
    for (const rupees of [5_000, 5_000, 5_000]) {
      await depositOk(u, goal.id, rupees);
      await nextDay(u, 10);
    }
    await nextDay(u); // 31 days old, 4th deposit day
    expect((await u.as('PUT', '/tracker/balance', { amountPaise: rs(40_000) })).status).toBe(200);
    const last = await depositOk(u, goal.id, 5_000);
    expect(last.milestonesCrossed).toEqual([100]);
    expect(last.coinsAwarded).toBe(250);
    expect(last.goal).toMatchObject({ status: 'achieved', achievedAt: expect.any(String) });
    const badges = await u.as('GET', '/badges');
    expect(badges.body.badges[0]).toEqual({
      badge: 'goal_achiever',
      earnedAt: expect.any(String),
    });
    const closed = await deposit(u, goal.id, 10);
    expectContract(closed, createGoalDeposit, 409);
    expect(closed.body.error.code).toBe('goal_not_active');
  });

  it('pays no goal reward when the goal is too new, but still gives the badge', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u, custom({ targetPaise: rs(2_000) }));
    const done = await depositOk(u, goal.id, 2_000);
    expect(done).toMatchObject({ milestonesCrossed: [25, 50, 75, 100], coinsAwarded: 75 });
    expect((await ledger(u.id)).some((r) => r.reason === 'goal_achieved')).toBe(false);
    const badges = await u.as('GET', '/badges');
    expect(badges.body.badges[0].earnedAt).not.toBeNull();
  });

  it('deleting takes back only the unspent goal coins from the last 30 days (rule 6, CL 34)', async () => {
    const u = await trackedUser(); // 50
    const goal = await newGoal(u, custom({ targetPaise: rs(4_000) })); // +25 first goal
    await depositOk(u, goal.id, 1_000); // +25 at 25%
    const freeze = await u.as('POST', '/streak/freezes', undefined, {
      'idempotency-key': randomUUID(),
    });
    expect(freeze.status).toBe(200); // spends the oldest 50 (setup)
    const res = await u.as('DELETE', `/goals/${goal.id}`);
    expectContract(res, deleteGoal, 204);
    const reversals = (await ledger(u.id)).filter((r) => r.type === 'reverse');
    expect(reversals).toEqual([expect.objectContaining({ coins: -25, detail: 'goal_deleted' })]);
    expect((await u.as('GET', '/coins')).body.balance).toBe(25);
    expect((await u.as('GET', '/goals')).body.goals).toEqual([]);
  });

  it('lowering the target takes back recent unspent goal coins; the emergency fund is not edited', async () => {
    const u = await trackedUser();
    const goal = await newGoal(u, custom({ targetPaise: rs(4_000) }));
    await depositOk(u, goal.id, 1_000);
    const lower = await u.as('PATCH', `/goals/${goal.id}`, { targetPaise: rs(3_000) });
    expectContract(lower, updateGoal, 200);
    expect(lower.body.targetPaise).toBe(rs(3_000));
    expect((await ledger(u.id)).filter((r) => r.type === 'reverse')).toEqual([
      expect.objectContaining({ coins: -25, detail: 'goal_target_lowered' }),
    ]);
    const ef = await newGoal(u, { kind: 'emergency' });
    expectContract(await u.as('PATCH', `/goals/${ef.id}`, { name: 'Rainy day' }), updateGoal, 400);
  });

  it("never shows or changes another user's goal", async () => {
    const a = await trackedUser();
    const b = await trackedUser();
    const goal = await newGoal(a);
    expectContract(await b.as('PATCH', `/goals/${goal.id}`, { name: 'Mine' }), updateGoal, 404);
    expectContract(await b.as('DELETE', `/goals/${goal.id}`), deleteGoal, 404);
    expectContract(await b.as('GET', `/goals/${goal.id}/deposits`), listGoalDeposits, 404);
    expectContract(await deposit(b, goal.id, 10), createGoalDeposit, 404);
    expect((await b.as('GET', '/goals')).body.goals).toEqual([]);
  });
});

describe('emergency fund (PRD §7.6 rules 1, 7; §4.10 rule 9)', () => {
  it('needs the quiz; one at a time; starts from the quiz answer', async () => {
    const fresh = await newUser(h);
    const noQuiz = await fresh.as('POST', '/goals', { kind: 'emergency' });
    expectContract(noQuiz, createGoal, 404);
    expect(noQuiz.body.error.code).toBe('quiz_not_taken');

    const u = await newUser(h);
    await takeQuiz(u, { ef: 20_000 });
    const ef = await newGoal(u, { kind: 'emergency' });
    expect(ef).toMatchObject({
      kind: 'emergency',
      tile: 'emergency_fund',
      openingPaise: rs(20_000),
      savedPaise: rs(20_000),
      targetPaise: rs(50_000), // 1× salary (PROPOSED steps)
      targetDate: null,
      milestonesReached: [],
    });
    expect(ef.etaMonths).toBeGreaterThan(0);
    const again = await u.as('POST', '/goals', { kind: 'emergency' });
    expectContract(again, createGoal, 409);
    expect(again.body.error.code).toBe('emergency_goal_exists');
  });

  it('skip path: a salary from setup is enough; starts at zero (journeys J2 step 4)', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryPaise: rs(50_000) });
    const ef = await newGoal(u, { kind: 'emergency' });
    expect(ef).toMatchObject({
      kind: 'emergency',
      openingPaise: 0,
      savedPaise: 0,
      targetPaise: rs(50_000), // 1× salary (PROPOSED)
    });
    const res = await depositOk(u, ef.id, 10_000);
    expect(res.levelChange).toBeNull();
    expect(res.goal.savedPaise).toBe(rs(10_000));
    expectContract(await u.as('GET', '/assessment'), getAssessment, 404);
  });

  it('re-runs the assessment on a deposit and steps the target up when reached (AC 7)', async () => {
    const u = await trackedUser();
    const before = await u.as('GET', '/assessment');
    expectContract(before, getAssessment, 200);
    expect(before.body.identity).toBe('grinder');

    const ef = await newGoal(u, { kind: 'emergency' });
    const res = await depositOk(u, ef.id, 50_000);
    expect(res.levelChange).toEqual({ from: 'grinder', to: 'strategist' });
    expect(res.milestonesCrossed).toEqual([25, 50, 75]);
    expect(res.goal).toMatchObject({
      status: 'active',
      targetPaise: rs(150_000),
      savedPaise: rs(50_000),
    });
    const after = await u.as('GET', '/assessment');
    expect(after.body).toMatchObject({ identity: 'strategist', trigger: 'emergency_goal_changed' });

    // Rule 9: a later quiz save keeps E at the fund's saved amount.
    const resaved = await u.as('PUT', '/profile/financial', {
      answers: (await u.as('GET', '/profile/financial')).body.answers,
      source: 'plan_inputs',
      baseVersion: 1,
    });
    expect(resaved.body.assessment.identity).toBe('strategist');
  });

  // Conformance goals.md (PRD r7, AC7): covered for deposits, but no test had taking money out of the
  // emergency fund bring the level down. Lane R's gap test, rebuilt.
  it('taking money out of the emergency fund re-runs the assessment and can lower the level', async () => {
    const u = await trackedUser();
    const ef = await newGoal(u, { kind: 'emergency' });
    const up = await depositOk(u, ef.id, 50_000);
    expect(up.levelChange).toEqual({ from: 'grinder', to: 'strategist' });

    const out = await deposit(u, ef.id, 50_000, { direction: 'withdrawal' });
    expectContract(out, createGoalDeposit, 201);
    expect(out.body.levelChange).toEqual({ from: 'strategist', to: 'grinder' });
    expect(out.body.goal).toMatchObject({ status: 'active', savedPaise: 0 });
    expect(out.body.milestonesCrossed).toEqual([]);
    const after = await u.as('GET', '/assessment');
    expect(after.body).toMatchObject({ identity: 'grinder', trigger: 'emergency_goal_changed' });
  });

  it('a retried deposit returns its first level change again (goal_deposits.level_change)', async () => {
    const u = await trackedUser();
    const ef = await newGoal(u, { kind: 'emergency' });
    const key = randomUUID();
    const first = await deposit(u, ef.id, 50_000, { key });
    expectContract(first, createGoalDeposit, 201);
    expect(first.body.levelChange).toEqual({ from: 'grinder', to: 'strategist' });
    const retry = await deposit(u, ef.id, 50_000, { key });
    expectContract(retry, createGoalDeposit, 201);
    expect(retry.body).toEqual(first.body);

    // A deposit that changes no level replays null.
    const quietKey = randomUUID();
    const quiet = await deposit(u, ef.id, 1_000, { key: quietKey });
    expect(quiet.body.levelChange).toBeNull();
    const quietRetry = await deposit(u, ef.id, 1_000, { key: quietKey });
    expect(quietRetry.body).toEqual(quiet.body);
    const rows = await h.db
      .select({ levelChange: schema.goalDeposits.levelChange })
      .from(schema.goalDeposits)
      .where(eq(schema.goalDeposits.goalId, ef.id));
    expect(rows.map((r) => r.levelChange)).toEqual(
      expect.arrayContaining([{ from: 'grinder', to: 'strategist' }, null]),
    );
  });
});
