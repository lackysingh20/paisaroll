import {
  buyStreakFreeze,
  buyTheme,
  createGoalDeposit,
  getCoins,
  getReferrals,
  listCoinHistory,
  listPendingCoins,
  listThemes,
  pushEntries,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { adjustCoins, expireCoins } from '../../../src/modules/coins';
import { expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  istDay,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

/** The coin rules no other test proves (docs/qa/conformance/api-rule-map.md C1, C5, C9, C11, C16, C17, C22, G11). */
const h = useHarness();
const DAY = 86_400_000;
const today = () => istDay(h.clock.now()) as LocalDate;
const key = () => ({ 'idempotency-key': randomUUID() });

async function trackedUser(options: Parameters<typeof newUser>[1] = {}) {
  const u = await newUser(h, options);
  await takeQuiz(u);
  await setUpTracker(u); // +50 coins
  return u;
}

async function nextDay(u: User, days = 1) {
  h.clock.advance(days * DAY);
  await u.renew();
}

const ledger = (u: User) =>
  h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, u.id));
const earned = async (u: User, reason: string) =>
  (await ledger(u)).filter((r) => r.type === 'earn' && r.reason === reason);
const reversed = async (u: User) => (await ledger(u)).filter((r) => r.type === 'reverse');

async function balanceOf(u: User): Promise<number> {
  const res = await u.as('GET', '/coins');
  expectContract(res, getCoins, 200);
  return res.body.balance;
}

/** A staff grant or removal, to set up a balance (WS-10 R-5). */
async function adjust(u: User, coins: number) {
  const id = await h.db.transaction((tx) =>
    adjustCoins(tx, h.deps, u.id, {
      coins,
      on: today(),
      actor: 'staff:test',
      idempotencyKey: randomUUID(),
    }),
  );
  expect(id).not.toBeNull();
}

async function pushOk(u: User, events: unknown[]) {
  const res = await push(h, u, events);
  expectContract(res, pushEntries, 200);
  return res.body;
}

async function newGoal(u: User, rupees: number) {
  const res = await u.as('POST', '/goals', {
    kind: 'custom',
    tile: 'trip',
    name: 'Goa trip',
    targetPaise: rs(rupees),
    targetDate: '2027-12-06',
  });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function deposit(u: User, goalId: string, rupees: number, direction = 'deposit') {
  const res = await u.as(
    'POST',
    `/goals/${goalId}/deposits`,
    { direction, amountPaise: rs(rupees), depositDate: today() },
    key(),
  );
  expectContract(res, createGoalDeposit, 201);
  return res.body;
}

/**
 * Goals of ₹20,000 made today, one deposit short of 100%: 3 deposits of ₹5,000 on separate days,
 * then 31 days old with a fresh balance. The next ₹5,000 meets every check of PRD §7.6 rule 5.
 */
async function goalsReadyToFinish(u: User, n: number) {
  const ids: string[] = [];
  for (let i = 0; i < n; i += 1) ids.push(await newGoal(u, 20_000));
  for (const wait of [10, 10, 11]) {
    for (const id of ids) await deposit(u, id, 5_000);
    await nextDay(u, wait);
  }
  expect((await u.as('PUT', '/tracker/balance', { amountPaise: rs(90_000) })).status).toBe(200);
  return ids;
}

describe('the balance is the sum of the ledger (PRD §9.9; SH §13.7)', () => {
  it('after every kind of row: earn, spend, reverse, staff grant and removal, expiry', async () => {
    const u = await trackedUser();
    const seen = new Set<string>();
    const check = async (step: string) => {
      const rows = await ledger(u);
      for (const r of rows) seen.add(`${r.type}:${r.reason}`);
      expect(await balanceOf(u), step).toBe(rows.reduce((s, r) => s + r.coins, 0));
    };
    await check('tracker setup');
    await pushOk(u, [ev.noSpend(h)]);
    await check('no spend today');
    await pushOk(u, [ev.create(h, expense(h, rs(40)))]);
    await check('the mark cleared by a spend');
    const goal = await newGoal(u, 4_000);
    await deposit(u, goal, 1_000);
    await check('first goal and a milestone');
    await adjust(u, 200);
    await check('staff grant');
    expectContract(await u.as('POST', '/streak/freezes', undefined, key()), buyStreakFreeze, 200);
    expectContract(await u.as('POST', '/themes/sunset/purchase', undefined, key()), buyTheme, 200);
    await check('a freeze and a theme');
    expect((await u.as('DELETE', `/goals/${goal}`)).status).toBe(204);
    await check('the goal deleted');
    await adjust(u, -30);
    await check('staff removal');
    await nextDay(u, 366); // every lot so far is past its 12 months
    await expireCoins(h.deps);
    await check('expiry');
    expect([...seen].sort()).toEqual(
      expect.arrayContaining([
        'earn:first_goal',
        'earn:goal_milestone',
        'earn:no_spend_day',
        'earn:support_adjustment',
        'earn:tracker_setup',
        'expire:expiry',
        'reverse:reversal',
        'spend:streak_freeze',
        'spend:support_adjustment',
        'spend:wrap_theme',
      ]),
    );
  });
});

describe('the 250 goal coins (PRD §7.6 rules 5–6, §9.9)', () => {
  it('one goal reward a calendar month: a second goal that month pays none, one next month does', async () => {
    const u = await trackedUser(); // 6 December
    const [a, b, c] = await goalsReadyToFinish(u, 3); // now 6 January
    expect((await deposit(u, a!, 5_000)).coinsAwarded).toBe(250);
    const second = await deposit(u, b!, 5_000);
    expect(second).toMatchObject({ milestonesCrossed: [100], coinsAwarded: 0 });
    expect(second.goal.status).toBe('achieved');

    await nextDay(u, 26); // 1 February
    expect((await u.as('PUT', '/tracker/balance', { amountPaise: rs(90_000) })).status).toBe(200);
    expect((await deposit(u, c!, 5_000)).coinsAwarded).toBe(250);
    expect(await earned(u, 'goal_achieved')).toHaveLength(2);
  });

  it('AC 6: deleting the goal 10 days later takes back only the 50 of 250 left; the balance is 0', async () => {
    const u = await trackedUser();
    const [goal] = await goalsReadyToFinish(u, 1);
    await deposit(u, goal!, 5_000);
    // Spends take the oldest coins first: everything else, then 200 of the 250.
    await adjust(u, -((await balanceOf(u)) - 50));
    await nextDay(u, 10);
    expect((await u.as('DELETE', `/goals/${goal}`)).status).toBe(204);
    expect(await reversed(u)).toEqual([
      expect.objectContaining({ coins: -50, detail: 'goal_deleted' }),
    ]);
    expect(await balanceOf(u)).toBe(0);
  });

  it.each([
    { days: 30, back: 250 },
    { days: 31, back: 0 },
  ])('deleted $days days after the reward: $back coins go back', async ({ days, back }) => {
    const u = await trackedUser();
    const [goal] = await goalsReadyToFinish(u, 1);
    await deposit(u, goal!, 5_000);
    const [reward] = await earned(u, 'goal_achieved');
    await nextDay(u, days);
    expect((await u.as('DELETE', `/goals/${goal}`)).status).toBe(204);
    const taken = (await reversed(u)).filter((r) => r.reversesId === reward!.id);
    expect(taken.reduce((s, r) => s - r.coins, 0)).toBe(back);
  });
});

describe('caps (PRD §9.9)', () => {
  /** Habit coins already earned on a day. */
  const habitCoins = (u: User, coins: number, on: string) =>
    h.db.insert(schema.coinLedger).values({
      userId: u.id,
      type: 'earn',
      reason: 'streak_week',
      coins,
      on,
      expiresOn: '2027-12-12',
      createdAt: h.clock.now(),
    });

  it('AC 5: with 190 habit coins that day, the 20-coin streak reward pays 10', async () => {
    const u = await trackedUser(); // 6 December
    for (let i = 0; i < 7; i += 1) {
      await pushOk(u, [ev.create(h, expense(h, rs(10)))]);
      if (i === 6) await habitCoins(u, 190, '2026-12-12');
      await nextDay(u);
    }
    const before = 50 + 190;
    expect(await balanceOf(u)).toBe(before + 10);
    expect((await earned(u, 'streak_week')).map((r) => [r.coins, r.on])).toEqual(
      expect.arrayContaining([[10, '2026-12-12']]),
    );
  });

  it('at 200 habit coins a day, a no-spend tap pays none but goal coins still pay in full', async () => {
    const u = await trackedUser();
    await habitCoins(u, 200, today());
    const tap = await pushOk(u, [ev.noSpend(h)]);
    expect(tap.results[0]).toMatchObject({ status: 'applied' });
    expect(await earned(u, 'no_spend_day')).toEqual([]);
    const goal = await newGoal(u, 4_000);
    expect((await deposit(u, goal, 1_000)).coinsAwarded).toBe(25);
    expect(await balanceOf(u)).toBe(50 + 200 + 25 + 25);
  });

  it('"No spend today" pays 8 times a calendar month; the 9th still counts for the streak', async () => {
    const u = await trackedUser(); // 6 December
    for (let i = 0; i < 9; i += 1) {
      await pushOk(u, [ev.noSpend(h)]);
      if (i < 8) await nextDay(u);
    }
    expect(await earned(u, 'no_spend_day')).toHaveLength(8);
    expect((await u.as('GET', '/streak')).body).toMatchObject({ current: 9, todayLogged: true });
  });
});

describe('coins are never money (PRD §9.9 AC 9; product rule 7)', () => {
  it('no response about coins carries an amount, a price or a ₹ sign', async () => {
    const inviter = await trackedUser();
    const held = await trackedUser({ referralCode: inviter.code, attestation: 'fail' });
    expect(held.id).not.toBe(inviter.id);
    await adjust(inviter, 200);
    const bodies = [
      [await inviter.as('GET', '/coins'), getCoins],
      [await inviter.as('GET', '/coins/history'), listCoinHistory],
      [await inviter.as('GET', '/coins/pending'), listPendingCoins],
      [await inviter.as('GET', '/referrals'), getReferrals],
      [await inviter.as('GET', '/themes'), listThemes],
      [await inviter.as('POST', '/themes/sunset/purchase', undefined, key()), buyTheme],
      [await inviter.as('POST', '/streak/freezes', undefined, key()), buyStreakFreeze],
    ] as const;
    expect(bodies[2][0].body.items).toHaveLength(1);
    for (const [res, route] of bodies) {
      expectContract(res, route, 200);
      const names = JSON.stringify(res.body)
        .match(/"[^"]+"(?=:)/g)!
        .join();
      expect(names, route.path).not.toMatch(/paise|rupee|inr|amount|value|worth|cash/i);
      expect(JSON.stringify(res.body), route.path).not.toMatch(/₹|\bRs\b|\bINR\b/);
    }
  });
});
