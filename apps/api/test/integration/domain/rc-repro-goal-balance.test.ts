import { createGoal, createGoalDeposit, getTrackerSummary } from '@paisaroll/contracts';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { istDay, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * Release-candidate finding R1. Owner of the code: lane H (WS6 api, `entries/store.ts`) with
 * lane F (WS1 engine, `currentBalance`). It fails until goal money leaves the spending balance.
 */
const h = useHarness();

const summary = async (u: User) => {
  const res = await u.as('GET', '/tracker/summary');
  expectContract(res, getTrackerSummary, 200);
  return res.body;
};

async function memberWithGoal() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u, { balancePaise: rs(50_000) });
  const goal = await u.as('POST', '/goals', {
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: rs(15_000),
    targetDate: '2027-06-06',
  });
  expectContract(goal, createGoal, 201);
  h.clock.advance(60_000);
  const move = async (direction: 'deposit' | 'withdrawal', rupees: number) =>
    expectContract(
      await u.as(
        'POST',
        `/goals/${goal.body.id}/deposits`,
        { direction, amountPaise: rs(rupees), depositDate: istDay(h.clock.now()) },
        { 'idempotency-key': randomUUID() },
      ),
      createGoalDeposit,
      201,
    );
  return { u, move };
}

describe('R1: goal money and the spending balance (PRD §6.18 rule 2, §7 AC 8)', () => {
  it('a deposit of ₹2,000 takes ₹2,000 out of it, and a take-out puts it back', async () => {
    const { u, move } = await memberWithGoal();
    await move('deposit', 2_000);
    expect((await summary(u)).balancePaise).toBe(rs(48_000));
    await move('withdrawal', 500);
    expect((await summary(u)).balancePaise).toBe(rs(48_500));
  });

  it('saving never raises what is left to spend', async () => {
    const { u, move } = await memberWithGoal();
    const before = (await summary(u)).leftUntilSalaryPaise;
    await move('deposit', 2_000);
    expect((await summary(u)).leftUntilSalaryPaise).toBeLessThanOrEqual(before);
  });
});
