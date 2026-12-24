import {
  createGoalDeposit,
  deleteGoal,
  listGoalDeposits,
  listGoals,
  updateGoal,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import type { RouteConfig } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * Every goal state against every action (PRD §7.4–§7.6), and what each does to the coins. A goal is
 * active, achieved or deleted; there is no paused state (`goal_status` in packages/db).
 */
const h = useHarness();
const DAY = 86_400_000;
type State = 'active' | 'achieved' | 'deleted';

const move = (u: User, id: string, rupees: number, direction = 'deposit') =>
  u.as(
    'POST',
    `/goals/${id}/deposits`,
    { direction, amountPaise: rs(rupees), depositDate: istDay(h.clock.now()) },
    { 'idempotency-key': randomUUID() },
  );
const balance = async (u: User) => (await u.as('GET', '/coins')).body.balance as number;
const badge = async (u: User) =>
  (await u.as('GET', '/badges')).body.badges.find(
    (b: { badge: string }) => b.badge === 'goal_achiever',
  ).earnedAt !== null;

/**
 * A ₹20,000 goal on day 31, with ₹5,000 added on days 0, 10 and 20 (25 coins each at 25, 50 and
 * 75%). With setup (50) and the first goal (25), that is 150 coins. The fourth ₹5,000 achieves it
 * and pays 250.
 */
async function goalIn(state: State) {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  const created = await u.as('POST', '/goals', {
    kind: 'custom',
    tile: 'trip',
    name: 'Goa trip',
    targetPaise: rs(20_000),
    targetDate: '2027-12-06',
  });
  expect(created.status).toBe(201);
  const id = created.body.id as string;
  for (const days of [10, 10, 11]) {
    expect((await move(u, id, 5_000)).status).toBe(201);
    h.clock.advance(days * DAY);
    await u.renew();
  }
  expect((await u.as('PUT', '/tracker/balance', { amountPaise: rs(40_000) })).status).toBe(200);
  expect(await balance(u)).toBe(150);
  if (state === 'achieved') expect((await move(u, id, 5_000)).status).toBe(201);
  if (state === 'deleted') expect((await u.as('DELETE', `/goals/${id}`)).status).toBe(204);
  return { u, id };
}

const ACTIONS: Record<
  string,
  { route: RouteConfig; run: (u: User, id: string) => ReturnType<User['as']> }
> = {
  deposit: { route: createGoalDeposit, run: (u, id) => move(u, id, 100) },
  'take out': { route: createGoalDeposit, run: (u, id) => move(u, id, 6_000, 'withdrawal') },
  'take out more than is saved': {
    route: createGoalDeposit,
    run: (u, id) => move(u, id, 20_001, 'withdrawal'),
  },
  rename: { route: updateGoal, run: (u, id) => u.as('PATCH', `/goals/${id}`, { name: 'Trek' }) },
  'raise the target': {
    route: updateGoal,
    run: (u, id) => u.as('PATCH', `/goals/${id}`, { targetPaise: rs(30_000) }),
  },
  'lower the target': {
    route: updateGoal,
    run: (u, id) => u.as('PATCH', `/goals/${id}`, { targetPaise: rs(16_000) }),
  },
  'achieve by a deposit': { route: createGoalDeposit, run: (u, id) => move(u, id, 5_000) },
  'achieve by lowering the target to what is saved': {
    route: updateGoal,
    run: (u, id) => u.as('PATCH', `/goals/${id}`, { targetPaise: rs(15_000) }),
  },
  delete: { route: deleteGoal, run: (u, id) => u.as('DELETE', `/goals/${id}`) },
};
type Action = keyof typeof ACTIONS;
interface Cell {
  status: number;
  code?: string;
  /** The coin balance afterwards. */
  coins: number;
  /** The goal afterwards; null when it is gone from the list. */
  goal: { status: 'active' | 'achieved'; saved: number } | null;
  badge?: boolean;
}

const active = (saved: number) => ({ status: 'active' as const, saved });
const achieved = (saved: number) => ({ status: 'achieved' as const, saved });
/** An achieved goal is closed: nothing changes. */
const closed: Cell = {
  status: 409,
  code: 'goal_not_active',
  coins: 400,
  goal: achieved(20_000),
  badge: true,
};
/** A deleted goal is not there. */
const gone: Cell = { status: 404, code: 'not_found', coins: 100, goal: null };

const TABLE: Record<State, Record<Action, Cell>> = {
  active: {
    deposit: { status: 201, coins: 150, goal: active(15_100) },
    // Milestones stay reached (rule 4), so their coins stay too.
    'take out': { status: 201, coins: 150, goal: active(9_000) },
    'take out more than is saved': {
      status: 422,
      code: 'withdrawal_exceeds_saved',
      coins: 150,
      goal: active(15_000),
    },
    rename: { status: 200, coins: 150, goal: active(15_000) },
    'raise the target': { status: 200, coins: 150, goal: active(15_000) },
    // Rule 6: the coins of days 10 and 20 go back; those of day 0 are 31 days old and stay.
    'lower the target': { status: 200, coins: 100, goal: active(15_000) },
    'achieve by a deposit': { status: 201, coins: 400, goal: achieved(20_000), badge: true },
    // Proposed in the code: rewards come only from deposits, so no 250 and no badge.
    'achieve by lowering the target to what is saved': {
      status: 200,
      coins: 100,
      goal: achieved(15_000),
    },
    delete: { status: 204, coins: 100, goal: null },
  },
  achieved: {
    deposit: closed,
    'take out': closed,
    'take out more than is saved': closed,
    rename: closed,
    'raise the target': closed,
    'lower the target': closed,
    'achieve by a deposit': closed,
    'achieve by lowering the target to what is saved': closed,
    // AC 6: the 250 goes back with the coins of days 10 and 20. The badge stays.
    delete: { status: 204, coins: 100, goal: null, badge: true },
  },
  deleted: {
    deposit: gone,
    'take out': gone,
    'take out more than is saved': gone,
    rename: gone,
    'raise the target': gone,
    'lower the target': gone,
    'achieve by a deposit': gone,
    'achieve by lowering the target to what is saved': gone,
    delete: gone,
  },
};

it('covers every state the database has', () => {
  expect(Object.keys(TABLE).sort()).toEqual([...schema.goalStatus.enumValues].sort());
});

describe.each(Object.keys(TABLE) as State[])('a goal that is %s', (state) => {
  it.each(Object.keys(ACTIONS))('%s', async (action) => {
    const cell = TABLE[state][action]!;
    const { u, id } = await goalIn(state);
    const before = await h.db
      .select()
      .from(schema.goalDeposits)
      .where(eq(schema.goalDeposits.goalId, id));

    const res = await ACTIONS[action]!.run(u, id);
    expectContract(res, ACTIONS[action]!.route, cell.status);
    if (cell.code) expect(res.body.error.code).toBe(cell.code);

    expect(await balance(u)).toBe(cell.coins);
    expect(await badge(u)).toBe(cell.badge ?? false);
    const list = await u.as('GET', '/goals');
    expectContract(list, listGoals, 200);
    expect(
      list.body.goals.map((g: { id: string; status: string; savedPaise: number }) => ({
        id: g.id,
        status: g.status,
        savedPaise: g.savedPaise,
      })),
    ).toEqual(cell.goal ? [{ id, status: cell.goal.status, savedPaise: rs(cell.goal.saved) }] : []);
    const deposits = await u.as('GET', `/goals/${id}/deposits`);
    expectContract(deposits, listGoalDeposits, cell.goal ? 200 : 404);
    if (cell.code) {
      // A refusal writes nothing.
      expect(
        await h.db.select().from(schema.goalDeposits).where(eq(schema.goalDeposits.goalId, id)),
      ).toEqual(before);
    }
  });
});

describe('the emergency fund (rule 1)', () => {
  let u: User;
  let id: string;
  beforeEach(async () => {
    u = await newUser(h);
    await takeQuiz(u); // ₹50,000 a month, nothing saved
    await setUpTracker(u);
    const ef = await u.as('POST', '/goals', { kind: 'emergency' });
    expect(ef.body).toMatchObject({ targetPaise: rs(50_000), status: 'active' });
    id = ef.body.id;
  });

  it('is never edited, active or achieved', async () => {
    const edit = () => u.as('PATCH', `/goals/${id}`, { name: 'Rainy day' });
    expectContract(await edit(), updateGoal, 400);
    for (const rupees of [50_000, 100_000, 150_000]) await move(u, id, rupees);
    expect((await u.as('GET', '/goals')).body.goals[0].status).toBe('achieved');
    expectContract(await edit(), updateGoal, 400);
  });

  it('steps 1×, 3×, 6× and is achieved only at the last; then it is closed until deleted', async () => {
    const steps = [];
    for (const rupees of [50_000, 100_000, 150_000]) {
      const { goal } = (await move(u, id, rupees)).body;
      steps.push([goal.targetPaise / 100, goal.status]);
    }
    expect(steps).toEqual([
      [150_000, 'active'],
      [300_000, 'active'],
      [300_000, 'achieved'],
    ]);
    const more = await move(u, id, 100);
    expectContract(more, createGoalDeposit, 409);
    expect(more.body.error.code).toBe('goal_not_active');
    expectContract(await u.as('DELETE', `/goals/${id}`), deleteGoal, 204);
    expectContract(await move(u, id, 100), createGoalDeposit, 404);
    expect((await u.as('POST', '/goals', { kind: 'emergency' })).status).toBe(201);
  });

  it('one deposit past the last step achieves it at 6×', async () => {
    const res = await move(u, id, 300_000);
    expectContract(res, createGoalDeposit, 201);
    expect(res.body).toMatchObject({
      milestonesCrossed: [25, 50, 75, 100],
      goal: { targetPaise: rs(300_000), savedPaise: rs(300_000), status: 'achieved' },
    });
    expect(await badge(u)).toBe(true);
  });

  it('one deposit past the first step only moves the target', async () => {
    const res = await move(u, id, 160_000);
    expect(res.body).toMatchObject({
      milestonesCrossed: [25, 50, 75],
      goal: { targetPaise: rs(300_000), status: 'active' },
    });
    expect(await badge(u)).toBe(false);
  });
});
