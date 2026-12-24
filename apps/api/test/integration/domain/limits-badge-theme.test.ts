import {
  createBill,
  createGoal,
  getMonthlyRead,
  listBadges,
  selectTheme,
  updateBill,
  updateGoal,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

/** Rules G4, B7, D4 and T3 of docs/qa/conformance/api-rule-map.md. */
const h = useHarness();

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u); // salary day 1
  return u;
}
const goal = (extra: object = {}) => ({
  kind: 'custom',
  tile: 'trip',
  name: 'Goa trip',
  targetPaise: rs(20_000),
  targetDate: '2027-06-06',
  ...extra,
});
const bill = (extra: object = {}) => ({
  name: 'Rent',
  amountPaise: rs(15_000),
  dueDay: 10,
  category: 'rent',
  ...extra,
});

/** Just outside each limit. */
const BAD_GOALS = [
  { targetPaise: rs(500) - 1 },
  { targetPaise: rs(50_00_000) + 1 },
  { name: 'G' },
  { name: '  G  ' },
  { name: 'G'.repeat(31) },
];
const BAD_BILLS = [
  { name: 'R' },
  { name: 'R'.repeat(31) },
  { amountPaise: rs(1) - 1 },
  { amountPaise: rs(10_00_000) + 1 },
  { dueDay: 0 },
  { dueDay: 32 },
];

describe('goal limits: ₹500 to ₹50,00,000, name 2 to 30 characters (PRD §7.4)', () => {
  it('takes each limit itself', async () => {
    const u = await trackedUser();
    for (const extra of [
      { targetPaise: rs(500), name: 'Go' },
      { targetPaise: rs(50_00_000), name: 'G'.repeat(30) },
    ]) {
      const res = await u.as('POST', '/goals', goal(extra));
      expectContract(res, createGoal, 201);
      expect(res.body).toMatchObject(extra);
    }
  });

  it('refuses one step past each limit, on create and on edit', async () => {
    const u = await trackedUser();
    const { id } = (await u.as('POST', '/goals', goal())).body;
    for (const extra of BAD_GOALS) {
      expectContract(await u.as('POST', '/goals', goal(extra)), createGoal, 400);
      expectContract(await u.as('PATCH', `/goals/${id}`, extra), updateGoal, 400);
    }
    expect((await u.as('GET', '/goals')).body.goals).toEqual([
      expect.objectContaining({ id, name: 'Goa trip', targetPaise: rs(20_000) }),
    ]);
  });
});

describe('bill limits: ₹1 to ₹10,00,000, name 2 to 30 characters, due day 1 to 31 (PRD §6.17)', () => {
  it('takes each limit itself', async () => {
    const u = await trackedUser();
    for (const extra of [
      { name: 'Re', amountPaise: rs(1), dueDay: 1 },
      { name: 'R'.repeat(30), amountPaise: rs(10_00_000), dueDay: 31 },
    ]) {
      const res = await u.as('POST', '/bills', bill(extra));
      expectContract(res, createBill, 201);
      expect(res.body).toMatchObject(extra);
    }
  });

  it('refuses one step past each limit, on create and on edit', async () => {
    const u = await trackedUser();
    const { id } = (await u.as('POST', '/bills', bill())).body;
    for (const extra of BAD_BILLS) {
      expectContract(await u.as('POST', '/bills', bill(extra)), createBill, 400);
      expectContract(await u.as('PATCH', `/bills/${id}`, extra), updateBill, 400);
    }
    expect((await u.as('GET', '/bills')).body.bills).toEqual([
      expect.objectContaining({ id, name: 'Rent', amountPaise: rs(15_000), dueDay: 10 }),
    ]);
  });
});

it('₹10K Saver: at ₹10,000 of deposits less take-outs, across goals (PRD §9.7)', async () => {
  const u = await trackedUser();
  const [a, b] = [
    (await u.as('POST', '/goals', goal())).body.id as string,
    (await u.as('POST', '/goals', goal({ name: 'Laptop' }))).body.id as string,
  ];
  const move = async (id: string, amountPaise: number, direction = 'deposit') => {
    const res = await u.as(
      'POST',
      `/goals/${id}/deposits`,
      { direction, amountPaise, depositDate: '2026-12-06' },
      { 'idempotency-key': randomUUID() },
    );
    expect(res.status).toBe(201);
  };
  const earned = async () => {
    const res = await u.as('GET', '/badges');
    expectContract(res, listBadges, 200);
    return (
      res.body.badges.find((x: { badge: string }) => x.badge === 'saver_10k').earnedAt !== null
    );
  };
  await move(a, rs(6_000));
  await move(a, rs(1_000), 'withdrawal');
  await move(b, rs(5_000) - 1); // ₹10,999.99 put in, one paisa short of ₹10,000 net
  expect(await earned()).toBe(false);
  await move(b, 1);
  expect(await earned()).toBe(true);
  await move(b, rs(4_000), 'withdrawal');
  expect(await earned()).toBe(true); // a badge is never taken away
});

it('the chosen theme styles the monthly read, and a closed month keeps the one it closed with', async () => {
  const u = await trackedUser();
  await h.db.insert(schema.coinLedger).values({
    userId: u.id,
    type: 'earn',
    reason: 'support_adjustment',
    coins: 200,
    on: '2026-12-06',
    expiresOn: '2027-12-06',
  });
  const select = async (as: User['as'], theme: string) =>
    expectContract(await as('PUT', '/themes/selected', { theme }), selectTheme, 200);
  const bought = await u.as('POST', '/themes/sunset/purchase', undefined, {
    'idempotency-key': randomUUID(),
  });
  expect(bought.status).toBeLessThan(300);
  await select(u.as, 'sunset');
  const themeOf = async (cycle: string) => {
    const res = await u.as('GET', `/insights/monthly-read?cycle=${cycle}`);
    expectContract(res, getMonthlyRead, 200);
    return res.body.theme;
  };
  expect(await themeOf('2026-12-01')).toBe('sunset');

  h.clock.set('2026-12-31T18:40:00.000Z'); // 00:10 IST on 1 January
  expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
  await u.renew();
  await select(u.as, 'classic');
  expect(await themeOf('2026-12-01')).toBe('sunset');
  expect(await themeOf('2027-01-01')).toBe('classic');
});
