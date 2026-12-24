import { getMonthlyRead, listCycleEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { ev, insertEntry, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * One closed month, with every number worked out by hand from the PRD (§4.10, §6.12, §8.6, §8.9) and
 * engine-spec (§5.3, §7.2, §12.4, §13.5, §13.7), then read back through every route that shows it.
 *
 * The member earns ₹50,000 on the 1st, has 6 months saved and answers ₹11,000 for lifestyle. Their
 * plan: essentials ₹16,500, lifestyle ₹5,000, Roll ₹5,000, investing ₹23,500. ₹11,000 is ₹6,000 over
 * the plan, so it is "affordable through Roll" only once ₹1,000 or more is carried: that lifts The
 * Money Master to The High Roller at the close, and only then (§7.2, Lifestyle / Roll).
 */
const h = useHarness();
const QUIZ = {
  home: 10_000,
  daily: 4_000,
  life: 11_000,
  ef: 300_000,
  inv: 0,
  term: 'yes',
} as const;
const JAN = '2027-01-01';
type Category = (typeof schema.category.enumValues)[number];

async function at(iso: string, u?: User) {
  h.clock.set(new Date(iso).toISOString());
  if (u) {
    await u.renew();
    h.clock.set(new Date(iso).toISOString());
  }
}
const spend = (u: User, date: string, rupees: number, category: Category, time = '10:00:00') =>
  insertEntry(h, u.id, {
    amountPaise: rs(rupees),
    category,
    entryDate: date,
    at: new Date(`${date}T${time}+05:30`),
  });

/** ₹200 of food every third day from the 1st to the 31st: 11 spends, ₹2,200, never outdated. */
async function member() {
  await at('2027-01-01T10:00+05:30');
  const u = await newUser(h);
  expect((await takeQuiz(u, QUIZ)).body.assessment.identity).toBe('money_master');
  expect((await setUpTracker(u, { balancePaise: rs(40_000) })).status).toBe(200);
  for (let d = JAN as LocalDate; d <= '2027-01-31'; d = addDays(d, 3))
    await spend(u, d, 200, 'food');
  return u;
}

const TABLES = [
  schema.monthlySummaries,
  schema.monthlyPlans,
  schema.coinLedger,
  schema.assessments,
  schema.entries,
  schema.userBadges,
  schema.notifications,
  schema.trackerProfiles,
] as const;
const everything = () =>
  Promise.all(
    TABLES.map(async (t) => (await h.db.select().from(t)).map((r) => JSON.stringify(r)).sort()),
  );

const summaryRow = async (u: User) =>
  (
    await h.db
      .select()
      .from(schema.monthlySummaries)
      .where(eq(schema.monthlySummaries.userId, u.id))
  )[0]!;
const plans = (u: User) =>
  h.db
    .select()
    .from(schema.monthlyPlans)
    .where(eq(schema.monthlyPlans.userId, u.id))
    .orderBy(asc(schema.monthlyPlans.cycleStart));
const coins = async (u: User) =>
  (await h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, u.id)))
    .map((c) => `${c.reason} ${c.coins}`)
    .sort();

describe('a month with everything in it', () => {
  let u: User;
  beforeEach(async () => {
    u = await member();
    // Eating out counts as Daily needs for this member, from January on.
    const map = await u.as('PUT', '/categories/map', {
      remaps: [{ category: 'eating_out', bucket: 'daily_needs' }],
    });
    expect(map.status).toBe(200);
    await at('2027-01-02T20:00+05:30', u);
    await push(h, u, [ev.noSpend(h)]);
    await at('2027-01-12T10:00+05:30', u);
    const goal = await u.as('POST', '/goals', {
      kind: 'custom',
      tile: 'trip',
      name: 'Goa trip',
      targetPaise: rs(20_000),
      targetDate: '2027-07-12',
    });
    const saved = await u.as(
      'POST',
      `/goals/${goal.body.id}/deposits`,
      { direction: 'deposit', amountPaise: rs(3_000), depositDate: '2027-01-12' },
      { 'idempotency-key': randomUUID() },
    );
    expect(saved.status).toBe(201);
    await insertEntry(h, u.id, {
      type: 'income',
      incomeKind: 'gift',
      amountPaise: rs(2_000),
      entryDate: '2027-01-12',
    });
    await spend(u, '2027-01-10', 900, 'eating_out');
    await spend(u, '2027-01-15', 6_000, 'shopping');
    // The last minute of January is January's; the first of February is not.
    await spend(u, '2027-01-31', 150, 'food', '23:59:59');
    await spend(u, '2027-02-01', 777, 'food', '00:00:00');
  });

  it('closes at 00:00 IST, not a millisecond before, and never twice', async () => {
    const before = await everything();
    await at('2027-01-31T23:59:59.999+05:30');
    expect(await closeCycles(h.deps)).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
    expect(await everything()).toEqual(before);

    await at('2027-02-01T00:00:00.000+05:30');
    expect(await closeCycles(h.deps)).toEqual({ closed: 1, alreadyClosed: 0, notTracked: 0 });
    const closed = await everything();
    for (const again of ['2027-02-01T00:10+05:30', '2027-02-01T23:59:59.999+05:30']) {
      await at(again);
      expect(await closeCycles(h.deps)).toEqual({ closed: 0, alreadyClosed: 1, notTracked: 0 });
      expect(await everything()).toEqual(closed);
    }
    await at('2027-02-02T00:10+05:30');
    expect(await closeCycles(h.deps)).toEqual({ closed: 0, alreadyClosed: 0, notTracked: 0 });
    expect(await everything()).toEqual(closed);
  });

  it('stores the numbers the month closed with', async () => {
    await at('2027-02-01T00:10+05:30');
    await closeCycles(h.deps);
    expect(await summaryRow(u)).toMatchObject({
      cycleStart: '2027-01-01',
      cycleEnd: '2027-01-31',
      // 2,200 + 150 food, 900 eating out, 6,000 shopping. February's 777 is not in it.
      spentPaise: rs(9_250),
      incomePaise: rs(2_000),
      savedPaise: rs(3_000),
      actuals: {
        byCategory: { food: rs(2_350), eating_out: rs(900), shopping: rs(6_000) },
        byBucket: { daily_needs: rs(3_250), lifestyle: rs(6_000), home_bills: 0 },
      },
      categoryMap: { eating_out: 'daily_needs' },
      // Lifestyle went ₹1,000 over the plan; the Roll's ₹5,000 covered it (D5).
      rollCarriedPaise: rs(4_000),
      // 11 food days, the 15th and the marked 2nd.
      daysLogged: 13,
      noSpendDays: 1,
      // One buy is 65% of the spend: 2.6 times both lines it passes, and "how" beats "what".
      moneyType: 'big_ticket',
      moneyTypeAlso: 'shopaholic',
      identityBefore: 'money_master',
      identityAfter: 'high_roller',
      theme: 'classic',
      lateEntriesUntil: '2027-02-07',
      updatedWithLateEntries: false,
    });
    expect(await plans(u)).toMatchObject([
      {
        cycleStart: '2027-01-01',
        status: 'closed',
        rollOpeningPaise: 0,
        rollContributionPaise: rs(5_000),
        rollSpentPaise: rs(1_000),
        rollExcessPaise: 0,
        rollClosingPaise: rs(4_000),
      },
      {
        cycleStart: '2027-02-01',
        cycleEnd: '2027-02-28',
        status: 'open',
        rollOpeningPaise: rs(4_000),
        rollContributionPaise: rs(5_000),
      },
    ]);
    // Over the lifestyle plan, so no 50 for it, even though the Roll covered it (§5.3 rule 4).
    expect(await coins(u)).toEqual([
      'balance_fresh 20',
      'first_goal 25',
      'no_spend_day 5',
      'tracker_setup 50',
    ]);
  });

  it('every route shows the same month, and moving a category afterwards changes none of it', async () => {
    await at('2027-02-01T00:10+05:30');
    await closeCycles(h.deps);
    await at('2027-02-01T09:00+05:30', u);

    const read = async () => {
      const res = await u.as('GET', `/insights/monthly-read?cycle=${JAN}`);
      expectContract(res, getMonthlyRead, 200);
      return res.body;
    };
    const summary = async () => (await u.as('GET', `/insights/summary?cycle=${JAN}`)).body;
    const pastEntries = async () => {
      const res = await u.as('GET', `/cycles/${JAN}/entries`);
      expectContract(res, listCycleEntries, 200);
      return res.body;
    };

    const month = await read();
    expect(month).toMatchObject({
      cycle: { start: '2027-01-01', end: '2027-01-31' },
      soFar: false,
      updatedWithLateEntries: false,
      theme: 'classic',
      levelRiseAssessmentId: expect.any(String),
    });
    expect(month.cards).toMatchObject([
      { kind: 'headline', savedPaise: rs(3_000), goalName: 'Goa trip', daysLogged: 13 },
      {
        kind: 'numbers',
        spentPaise: rs(9_250),
        biggestDay: { date: '2027-01-15', spentPaise: rs(6_000) },
        topCategory: 'shopping',
        noSpendDays: 1,
        // Lifestyle is the one that went over.
        bucketsWithinPlan: 4,
        bucketsPlanned: 5,
        rollCarriedPaise: rs(4_000),
      },
      { kind: 'report_card', reportCard: { status: 'building_baseline' }, previousOverall: null },
      {
        kind: 'money_type',
        moneyType: {
          status: 'ready',
          type: 'big_ticket',
          also: 'shopaholic',
          inARow: 1,
          soFar: false,
        },
      },
      { kind: 'next_month', levelChange: { from: 'money_master', to: 'high_roller' } },
    ]);

    const jan = await summary();
    const actual = (s: typeof jan) =>
      Object.fromEntries(
        s.buckets.map((b: { bucket: string; actualPaise: number }) => [b.bucket, b.actualPaise]),
      );
    expect(jan).toMatchObject({
      spentPaise: rs(9_250),
      incomePaise: rs(2_000),
      saved: { plannedPaise: rs(23_500), depositedPaise: rs(3_000) },
      roll: {
        availablePaise: rs(5_000),
        usedPaise: rs(1_000),
        leftPaise: rs(4_000),
        beyondRollPaise: 0,
      },
      moneyType: { type: 'big_ticket', soFar: false },
    });
    expect(actual(jan)).toEqual({
      home_bills: 0,
      daily_needs: rs(3_250),
      family: 0,
      loans_emis: 0,
      lifestyle: rs(6_000),
    });
    expect((await u.as('GET', '/insights/money-type')).body.history).toEqual([
      { cycleStart: JAN, type: 'big_ticket' },
    ]);
    expect((await u.as('GET', '/plan/history')).body.plans).toMatchObject([
      { cycle: { start: JAN }, status: 'closed', roll: { closingPaise: rs(4_000) } },
    ]);
    expect((await u.as('GET', '/assessment')).body.identity).toBe('high_roller');
    expect((await u.as('GET', '/coins')).body.balance).toBe(100);
    const entries = await pastEntries();
    expect(entries.bucketCategories.daily_needs).toContain('eating_out');

    // B3: February's map is not January's.
    expect((await u.as('PUT', '/categories/map', { remaps: [] })).status).toBe(200);
    expect(await read()).toEqual(month);
    expect(actual(await summary())).toEqual(actual(jan));
    expect((await pastEntries()).bucketCategories).toEqual(entries.bucketCategories);
  });
});

it('lifestyle past the plan and the Roll: the rest is excess, nothing is carried, the level stays', async () => {
  const u = await member();
  await spend(u, '2027-01-15', 12_000, 'shopping'); // ₹7,000 over: ₹5,000 from the Roll, ₹2,000 beyond
  await at('2027-02-01T00:10+05:30');
  await closeCycles(h.deps);
  const [jan, feb] = await plans(u);
  expect(jan).toMatchObject({
    rollSpentPaise: rs(5_000),
    rollExcessPaise: rs(2_000),
    rollClosingPaise: 0,
  });
  expect(feb).toMatchObject({ rollOpeningPaise: 0 });
  expect(await summaryRow(u)).toMatchObject({
    rollCarriedPaise: 0,
    identityBefore: 'money_master',
    identityAfter: 'money_master',
  });
  await at('2027-02-01T09:00+05:30', u);
  const { body } = await u.as('GET', `/insights/monthly-read?cycle=${JAN}`);
  expect(body).not.toHaveProperty('levelRiseAssessmentId');
  expect(body.cards.at(-1)).toMatchObject({ kind: 'next_month', levelChange: null });
});

it.each([
  ['10 spends within the lifestyle plan earn the 50', 10, true],
  ['9 spends do not: a month hardly logged is not a month within plan (Proposed)', 9, false],
])('%s', async (_, spends, earned) => {
  await at('2027-01-01T10:00+05:30');
  const u = await newUser(h);
  await takeQuiz(u, QUIZ);
  await setUpTracker(u);
  for (let i = 0; i < spends; i += 1)
    await spend(u, addDays(JAN as LocalDate, i * 3), 500, 'shopping'); // ₹5,000: exactly the plan
  await at('2027-02-01T00:10+05:30');
  await closeCycles(h.deps);
  expect((await coins(u)).includes('lifestyle_within_plan 50')).toBe(earned);
  expect(await summaryRow(u)).toMatchObject({ rollCarriedPaise: rs(5_000) });
});
