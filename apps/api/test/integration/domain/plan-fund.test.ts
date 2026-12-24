import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { useHarness } from '../../support/harness';
import { newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * The emergency fund and the month's plan (engine-spec §4.1: E is the balance at the start of the
 * cycle; §5.2 rules 1–2: completion is decided at the start of each cycle, and the Roll and investing
 * take its share from the next one). ₹60,000 salary, ₹30,000 essentials: the baseline of §5.5.
 */
const h = useHarness();
const DEC = { emergencyPaise: rs(9_000), lifestylePaise: rs(6_000), rollPaise: rs(3_000) };

async function member(ef: number) {
  const u = await newUser(h);
  await takeQuiz(u, { salary: 60_000, home: 20_000, daily: 10_000, family: 0, term: 'yes', ef });
  expect((await setUpTracker(u)).status).toBe(200);
  const goal = await u.as('POST', '/goals', { kind: 'emergency' });
  expect(goal.status).toBe(201);
  const deposit = async (rupees: number, depositDate = '2026-12-06') => {
    const res = await u.as(
      'POST',
      `/goals/${goal.body.id}/deposits`,
      { direction: 'deposit', amountPaise: rs(rupees), depositDate },
      { 'idempotency-key': randomUUID() },
    );
    expect(res.status).toBe(201);
  };
  return { u, deposit };
}
const plan = async (u: User) => (await u.as('GET', '/plan/current')).body;
async function nextMonth(u: User) {
  h.clock.set('2026-12-31T18:40:00.000Z');
  await closeCycles(h.deps);
  h.clock.set('2027-01-01T04:30:00.000Z');
  await u.renew();
}

describe('a deposit to the emergency fund during the cycle', () => {
  it('that completes it leaves this plan as it is; the Roll and investing grow from the next', async () => {
    const { u, deposit } = await member(330_000);
    await deposit(30_000);
    expect(await plan(u)).toMatchObject({
      planned: { ...DEC, investmentPaise: rs(12_000), emergencyComplete: false },
      roll: { contributionPaise: rs(3_000) },
      emergency: { openingPaise: rs(330_000), contributionPaise: rs(9_000) },
    });

    await nextMonth(u);
    expect(await plan(u)).toMatchObject({
      planned: {
        emergencyPaise: 0,
        lifestylePaise: rs(6_000),
        rollPaise: rs(6_000),
        investmentPaise: rs(18_000),
        emergencyComplete: true,
      },
      // Nothing was spent: December's ₹3,000 carries over.
      roll: { openingPaise: rs(3_000), contributionPaise: rs(6_000) },
      emergency: { openingPaise: rs(360_000), contributionPaise: 0 },
    });
  });

  it('that leaves less than one contribution to go shortens the next one, not this one', async () => {
    const { u, deposit } = await member(330_000);
    await deposit(25_000);
    expect((await plan(u)).planned).toMatchObject(DEC);
    await nextMonth(u);
    expect((await plan(u)).planned).toMatchObject({
      emergencyPaise: rs(5_000),
      rollPaise: rs(3_000),
      investmentPaise: rs(16_000),
    });
  });

  it('stays out of this plan when an answer is changed later in the cycle', async () => {
    const { u, deposit } = await member(330_000);
    await deposit(30_000);
    const quiz = { salary: 60_000, home: 18_000, daily: 10_000, family: 0, term: 'yes' } as const;
    expect((await takeQuiz(u, { ...quiz, ef: 330_000 }, 1)).status).toBe(200);
    // ₹2,000 less rent goes to investing at once (PR-BRD §04); the fund still counts from the start.
    expect((await plan(u)).planned).toMatchObject({ ...DEC, investmentPaise: rs(14_000) });
  });

  it('is left out of a plan made after it: the plan opens with the fund as the cycle began', async () => {
    const { u, deposit } = await member(330_000);
    // Salary day, before the plan is made: the first thing the member does is save.
    h.clock.set('2027-01-01T04:30:00.000Z');
    await u.renew();
    await deposit(30_000, '2027-01-01');
    expect(await plan(u)).toMatchObject({
      cycle: { start: '2027-01-01' },
      planned: { ...DEC, emergencyComplete: false },
      emergency: { openingPaise: rs(330_000) },
    });
  });
});
