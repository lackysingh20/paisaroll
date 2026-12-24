import { getTodayInsight } from '@paisaroll/contracts';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * PRD §8.11 rule 2: before 10 spends Home draws from days to salary, streak progress, Roll left,
 * next bill, goal progress and emergency-fund progress. Each appears only when it is true.
 */
const h = useHarness();
const DAY = 86_400_000;

/** What Home shows over the next days, by key: resting insights let every candidate have its turn. */
async function overDays(u: User, days: number) {
  const seen = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < days; i += 1) {
    if (i > 0) {
      h.clock.advance(DAY);
      await u.renew();
    }
    const res = await u.as('GET', '/insights/today');
    expectContract(res, getTodayInsight, 200);
    const x = res.body.insight;
    if (x && !seen.has(x.key)) seen.set(x.key, x.values);
  }
  return seen;
}
const spend = (u: User, rupees: number, category: 'food' | 'shopping' = 'food') =>
  insertEntry(h, u.id, { amountPaise: rs(rupees), category, entryDate: '2026-12-06' });

describe('the early pool, before 10 spends', () => {
  it('a new member on the skip path has only days to salary to hear about', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryPaise: rs(50_000) });
    expect([...(await overDays(u, 6)).keys()]).toEqual(['days_to_salary']);
  });

  it('with a plan, a bill and goals: each one in turn, with the member’s own numbers', async () => {
    const u = await newUser(h);
    await takeQuiz(u); // Roll ₹2,500 a month, emergency ₹7,500, salary ₹50,000
    await setUpTracker(u);
    await u.as('POST', '/bills', { name: 'Rent', amountPaise: rs(15_000), dueDay: 28 });
    const deposit = (id: string, rupees: number) =>
      u.as(
        'POST',
        `/goals/${id}/deposits`,
        { direction: 'deposit', amountPaise: rs(rupees), depositDate: '2026-12-06' },
        { 'idempotency-key': randomUUID() },
      );
    const trip = await u.as('POST', '/goals', {
      kind: 'custom',
      tile: 'trip',
      name: 'Goa trip',
      targetPaise: rs(20_000),
      targetDate: '2027-06-06',
    });
    expect((await deposit(trip.body.id, 5_000)).status).toBe(201);
    const fund = await u.as('POST', '/goals', { kind: 'emergency' });
    expect(fund.status).toBe(201);
    // ₹1,000 over the ₹5,000 lifestyle plan comes off the Roll.
    await spend(u, 6_000, 'shopping');

    const seen = await overDays(u, 6);
    expect(seen.get('days_to_salary')).toEqual({ n: 26 });
    expect(seen.get('roll_left')).toEqual({ leftPaise: rs(1_500) });
    expect(seen.get('next_bill')).toEqual({
      name: 'Rent',
      amountPaise: rs(15_000),
      date: '2026-12-28',
    });
    expect(seen.get('goal_progress')).toEqual({ name: 'Goa trip', pct: 25 });
    expect(seen.get('emergency_progress')).toEqual({ pct: 0 });
    // The Roll on Home is the Roll on Insights.
    const summary = await u.as('GET', '/insights/summary');
    expect(summary.body.roll.leftPaise).toBe(rs(1_500));
    expect(summary.body.tiles).toEqual([]);
  });

  it('a used-up Roll and a settled bill are not mentioned', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const rent = await u.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(1_000),
      dueDay: 28,
    });
    await u.as('POST', `/bills/${rent.body.id}/skip`);
    await spend(u, 9_000, 'shopping'); // ₹4,000 over a ₹2,500 Roll
    // The spend made a streak of 1, which is true to say; the other two are not.
    const seen = await overDays(u, 8);
    expect([...seen.keys()]).toEqual(['days_to_salary', 'streak_progress']);
  });

  it('gives way to the main pool at the 10th spend', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryPaise: rs(50_000) });
    for (let i = 0; i < 9; i += 1) await spend(u, 500);
    expect([...(await overDays(u, 1)).keys()]).toEqual(['days_to_salary']);
    await spend(u, 500);
    expect([...(await overDays(u, 1)).keys()]).toEqual(['days_of_work']);
  });
});
