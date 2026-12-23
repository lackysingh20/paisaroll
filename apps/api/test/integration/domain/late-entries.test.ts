import {
  createGoal,
  createGoalDeposit,
  getMonthlyRead,
  markBillPaid,
  pushEntries,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import {
  ev,
  expense,
  insertEntry,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
  type User,
} from './helpers';

// Engine-spec §11.7 rules 3–5 and §13.7 rule 5 (CL 63; PROPOSED (engine) G27), vector T-16: a
// late entry for the cycle that just closed updates that cycle's plan vs actual and Roll, moves the
// current Roll opening by the same amount, and marks the stored monthly read; the money type and
// report card stay locked.
const h = useHarness();
const { monthlyPlans, monthlySummaries } = schema;

const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

async function at(date: string, time: string, u: User) {
  h.clock.set(ist(date, time));
  await u.renew();
}

const plans = (u: User) =>
  h.db
    .select()
    .from(monthlyPlans)
    .where(eq(monthlyPlans.userId, u.id))
    .orderBy(asc(monthlyPlans.cycleStart));

const summaryOf = async (u: User) =>
  (
    await h.db
      .select()
      .from(monthlySummaries)
      .where(and(eq(monthlySummaries.userId, u.id), eq(monthlySummaries.cycleStart, '2027-01-01')))
  )[0]!;

/**
 * T-16's closed cycle: Lifestyle plan ₹5,000, Roll opening ₹0 + contribution ₹2,500; Lifestyle
 * actual ₹6,000 (Roll used ₹1,000, closing ₹1,500). Closed on 1 Feb; today is 3 Feb ("day 3").
 */
async function t16() {
  h.clock.set(ist('2027-01-01', '10:00'));
  const u = await newUser(h);
  await takeQuiz(u);
  expect((await setUpTracker(u, { salaryDay: 1, balancePaise: rs(40_000) })).status).toBe(200);
  await h.db
    .update(monthlyPlans)
    .set({ lifestylePaise: rs(5_000), rollOpeningPaise: 0, rollContributionPaise: rs(2_500) })
    .where(eq(monthlyPlans.userId, u.id));
  for (const [date, rupees] of [
    ['2027-01-05', 2_000],
    ['2027-01-12', 2_000],
    ['2027-01-19', 2_000],
  ] as const) {
    await insertEntry(h, u.id, {
      amountPaise: rs(rupees),
      category: 'eating_out',
      entryDate: date,
      at: new Date(ist(date, '10:00')),
    });
  }
  await at('2027-02-01', '00:10', u);
  expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
  await at('2027-02-03', '10:00', u);

  const [jan, feb] = await plans(u);
  expect(jan).toMatchObject({ rollSpentPaise: rs(1_000), rollClosingPaise: rs(1_500) });
  expect(feb).toMatchObject({ cycleStart: '2027-02-01', rollOpeningPaise: rs(1_500) });
  return u;
}

type Cards = { kind: string; [k: string]: unknown }[];
async function read(u: User) {
  const res = await u.as('GET', '/insights/monthly-read?cycle=2027-01-01');
  expectContract(res, getMonthlyRead, 200);
  return res.body as { updatedWithLateEntries: boolean; cards: Cards };
}
const card = (r: { cards: Cards }, kind: string) => r.cards.find((c) => c.kind === kind);

const lateMeal = (rupees: number) =>
  expense(h, rs(rupees), { category: 'eating_out', entryDate: '2027-01-30' });

describe('late entries for the cycle just closed (T-16)', () => {
  it('a late ₹800 Eating out: Roll used ₹1,800, closing ₹700, current opening ₹700; read marked, type and grade locked', async () => {
    const u = await t16();
    const before = await summaryOf(u);
    const readBefore = await read(u);
    const contribution = (await plans(u))[1]!.rollContributionPaise;

    const res = await push(h, u, [ev.create(h, lateMeal(800))]);
    expectContract(res, pushEntries, 200);
    expect(res.body.results[0].status).toBe('applied');

    const [jan, feb] = await plans(u);
    expect(jan).toMatchObject({
      status: 'closed',
      rollSpentPaise: rs(1_800),
      rollClosingPaise: rs(700),
      rollExcessPaise: 0,
    });
    // The current cycle's opening moves; its contribution, fixed on salary day, does not.
    expect(feb).toMatchObject({
      rollOpeningPaise: rs(700),
      rollContributionPaise: contribution,
    });

    const after = await summaryOf(u);
    expect(after).toMatchObject({
      updatedWithLateEntries: true,
      spentPaise: rs(6_800),
      rollCarriedPaise: rs(700),
      moneyType: before.moneyType,
      moneyTypeProof: before.moneyTypeProof,
      reportCard: before.reportCard,
      identityAfter: before.identityAfter,
    });
    expect((after.actuals as { byBucket: { lifestyle: number } }).byBucket.lifestyle).toBe(
      rs(6_800),
    );

    const r = await read(u);
    expect(r.updatedWithLateEntries).toBe(true);
    expect(card(r, 'numbers')).toMatchObject({ spentPaise: rs(6_800), rollCarriedPaise: rs(700) });
    expect(card(r, 'report_card')).toEqual(card(readBefore, 'report_card'));
    expect(card(r, 'money_type')).toEqual(card(readBefore, 'money_type'));
  });

  it('deleting the late entry puts the Roll back; the read keeps its note', async () => {
    const u = await t16();
    const id = randomUUID();
    const created = await push(h, u, [ev.create(h, lateMeal(800), id)]);
    const del = await push(h, u, [ev.remove(h, id, created.body.results[0].entity.version)]);
    expect(del.body.results[0].status).toBe('applied');

    const [jan, feb] = await plans(u);
    expect(jan).toMatchObject({ rollSpentPaise: rs(1_000), rollClosingPaise: rs(1_500) });
    expect(feb).toMatchObject({ rollOpeningPaise: rs(1_500) });
    expect(await summaryOf(u)).toMatchObject({
      updatedWithLateEntries: true,
      spentPaise: rs(6_000),
      rollCarriedPaise: rs(1_500),
    });
  });

  it('the Roll never goes negative: a late ₹3,000 uses it all and the rest is excess', async () => {
    const u = await t16();
    await push(h, u, [ev.create(h, lateMeal(3_000))]);
    const [jan, feb] = await plans(u);
    expect(jan).toMatchObject({
      rollSpentPaise: rs(2_500),
      rollClosingPaise: 0,
      rollExcessPaise: rs(1_500),
    });
    expect(feb).toMatchObject({ rollOpeningPaise: 0 });
  });

  it('a current-cycle entry changes nothing in the closed cycle', async () => {
    const u = await t16();
    await push(h, u, [
      ev.create(h, expense(h, rs(800), { category: 'eating_out', entryDate: '2027-02-02' })),
    ]);
    const [jan, feb] = await plans(u);
    expect(jan).toMatchObject({ rollClosingPaise: rs(1_500) });
    expect(feb).toMatchObject({ rollOpeningPaise: rs(1_500) });
    expect(await summaryOf(u)).toMatchObject({
      updatedWithLateEntries: false,
      spentPaise: rs(6_000),
    });
  });

  it('a bill marked paid on a late date counts the same way', async () => {
    const u = await t16();
    const created = await u.as('POST', '/bills', {
      name: 'Dinner club',
      amountPaise: rs(800),
      dueDay: 30,
      category: 'eating_out',
    });
    expect(created.status).toBe(201);
    const paid = await u.as(
      'POST',
      `/bills/${created.body.id}/paid`,
      { paidOn: '2027-01-30' },
      { 'idempotency-key': randomUUID() },
    );
    expectContract(paid, markBillPaid, 200);

    const [jan, feb] = await plans(u);
    expect(jan).toMatchObject({ rollClosingPaise: rs(700) });
    expect(feb).toMatchObject({ rollOpeningPaise: rs(700) });
    expect(await summaryOf(u)).toMatchObject({
      updatedWithLateEntries: true,
      spentPaise: rs(6_800),
    });
    expect((await read(u)).updatedWithLateEntries).toBe(true);
  });

  // CL 106 Q6 (owner, 2026-12-23): a goal deposit dated in the cycle just closed gets the same
  // 7-day allowance, and updates that cycle's read as a late entry does (lane R conformance).
  it('a late goal deposit marks the closed read; it is not a spend, so the Roll does not move', async () => {
    const u = await t16();
    const goal = await u.as('POST', '/goals', {
      kind: 'custom',
      tile: 'new_phone',
      name: 'New phone',
      targetPaise: rs(15_000),
      targetDate: '2027-06-06',
    });
    expectContract(goal, createGoal, 201);
    const dep = await u.as(
      'POST',
      `/goals/${goal.body.id}/deposits`,
      { direction: 'deposit', amountPaise: rs(500), depositDate: '2027-01-30' },
      { 'idempotency-key': randomUUID() },
    );
    expectContract(dep, createGoalDeposit, 201);

    const [jan, feb] = await plans(u);
    expect(jan).toMatchObject({ rollSpentPaise: rs(1_000), rollClosingPaise: rs(1_500) });
    expect(feb).toMatchObject({ rollOpeningPaise: rs(1_500) });
    expect(await summaryOf(u)).toMatchObject({ updatedWithLateEntries: true });
    expect((await read(u)).updatedWithLateEntries).toBe(true);
  });
});
