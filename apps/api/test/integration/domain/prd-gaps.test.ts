import {
  applyStatement,
  createGoal,
  getAssessment,
  getCurrentCheckin,
  getEntitlements,
  getFinancialProfile,
  getTrackerSummary,
  pushEntries,
  saveTrackerProfile,
  updateBalance,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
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

/** PRD lines that were built with no api test (docs/prd-trace, "Built, no test"). */
const h = useHarness();
const DAY = 86_400_000;
const today = () => istDay(h.clock.now());

async function at(date: string, u?: User) {
  h.clock.set(new Date(Date.parse(`${date}T10:00:00.000+05:30`)).toISOString());
  await u?.renew();
}

async function tracked() {
  const u = await newUser(h);
  await takeQuiz(u); // parity: Emergency ₹7,500, Investing ₹11,500
  await setUpTracker(u); // salary day 1, balance ₹50,000
  return u;
}

async function summaryOf(u: User) {
  const res = await u.as('GET', '/tracker/summary');
  expectContract(res, getTrackerSummary, 200);
  return res.body;
}

async function create(u: User, body: Record<string, unknown>) {
  const res = await u.as('POST', '/goals', body);
  expectContract(res, createGoal, 201);
  return res.body.id as string;
}
const newEmergencyFund = (u: User) => create(u, { kind: 'emergency' });
const newGoal = (u: User) =>
  create(u, {
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: rs(60_000),
    targetDate: '2027-12-06',
  });

async function move(u: User, goalId: string, rupees: number, direction = 'deposit') {
  const res = await u.as(
    'POST',
    `/goals/${goalId}/deposits`,
    { direction, amountPaise: rs(rupees), depositDate: today() },
    { 'idempotency-key': randomUUID() },
  );
  expect(res.status).toBe(201);
}

async function send(u: User, event: unknown) {
  const res = await push(h, u, [event]);
  expectContract(res, pushEntries, 200);
  expect(res.body.results[0].status).toBe('applied');
}
const invest = (u: User, rupees: number) =>
  send(
    u,
    ev.create(h, {
      type: 'investment',
      amountPaise: rs(rupees),
      entryDate: today(),
      source: 'manual',
    }),
  );

const assessmentsOf = (userId: string) =>
  h.db
    .select()
    .from(schema.assessments)
    .where(eq(schema.assessments.userId, userId))
    .orderBy(asc(schema.assessments.createdAt));

describe('a salary change stores a new assessment, whichever way it comes (PRD §4.10 rule 7)', () => {
  /** A statement the member has uploaded and not applied yet. */
  async function statement(userId: string) {
    const [grant] = await h.db
      .select()
      .from(schema.consents)
      .where(eq(schema.consents.userId, userId))
      .limit(1);
    const [row] = await h.db
      .insert(schema.statements)
      .values({ userId, consentId: grant!.id, status: 'parsed', pattern: { billKeys: [] } })
      .returning();
    return row!.id;
  }

  it('changed on the salary screen', async () => {
    const u = await tracked();
    const before = await assessmentsOf(u.id);
    const res = await u.as('PUT', '/tracker/profile', { salaryDay: 1, salaryPaise: rs(80_000) });
    expectContract(res, saveTrackerProfile, 200);

    const after = await assessmentsOf(u.id);
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)).toMatchObject({ trigger: 'salary_changed' });
    expect(after.at(-1)!.engineVersion).toBeTruthy();
    expect(after.at(-1)!.benchmarkVersion).toBeTruthy();
    const now = await u.as('GET', '/assessment');
    expectContract(now, getAssessment, 200);
    expect(now.body.id).toBe(after.at(-1)!.id);

    // The same salary again changes nothing, so it stores nothing.
    await u.as('PUT', '/tracker/profile', { salaryDay: 1, salaryPaise: rs(80_000) });
    expect(await assessmentsOf(u.id)).toHaveLength(after.length);
  });

  it.each(['with a tracker', 'setting the tracker up'])(
    'taken from a statement, %s',
    async (how) => {
      const u = how === 'with a tracker' ? await tracked() : await newUser(h);
      if (how !== 'with a tracker') await takeQuiz(u);
      const before = await assessmentsOf(u.id);
      const res = await u.as('POST', `/statements/${await statement(u.id)}/apply`, {
        salary: { amountPaise: rs(80_000), dayOfMonth: 1 },
        balancePaise: rs(61_200),
        bills: [],
        spends: [],
      });
      expectContract(res, applyStatement, 200);

      const after = await assessmentsOf(u.id);
      expect(after).toHaveLength(before.length + 1);
      expect(after.at(-1)).toMatchObject({ trigger: 'statement_salary_applied' });
    },
  );
});

describe('planned savings set aside, with a quiz plan (PRD §6.18 rules 5–7)', () => {
  it('each deposit and investment takes its own line down, and each stops at ₹0', async () => {
    const u = await tracked();
    expect((await summaryOf(u)).setAsidePaise).toBe(rs(7_500 + 11_500));
    await invest(u, 1_500);
    expect((await summaryOf(u)).setAsidePaise).toBe(rs(7_500 + 10_000));
    const phone = await newGoal(u);
    await move(u, phone, 4_000);
    expect((await summaryOf(u)).setAsidePaise).toBe(rs(7_500 + 6_000));
    await move(u, phone, 1_000, 'withdrawal');
    expect((await summaryOf(u)).setAsidePaise).toBe(rs(7_500 + 7_000));

    // Past the investing line: it stops at ₹0 and takes nothing off the emergency line.
    await invest(u, 9_000);
    expect((await summaryOf(u)).setAsidePaise).toBe(rs(7_500));
    const fund = await newEmergencyFund(u);
    await move(u, fund, 2_500);
    expect((await summaryOf(u)).setAsidePaise).toBe(rs(5_000));
    await move(u, fund, 6_000);
    expect((await summaryOf(u)).setAsidePaise).toBe(0);
  });

  it('₹20,000 with a ₹5,000 bill and ₹6,000 to set aside leaves ₹9,000, ₹429 a day (§6 AC 1)', async () => {
    await at('2027-04-10'); // salary day the 1st, a 30-day month
    const u = await tracked();
    await invest(u, 11_500);
    const fund = await newEmergencyFund(u);
    await move(u, fund, 1_500);
    const bill = await u.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(5_000),
      dueDay: 20,
      category: 'rent',
    });
    expect(bill.status).toBe(201);
    h.clock.advance(60_000);
    const saved = await u.as('PUT', '/tracker/balance', { amountPaise: rs(20_000) });
    expectContract(saved, updateBalance, 200);

    const s = await summaryOf(u);
    expect(s).toMatchObject({
      balancePaise: rs(20_000),
      billsDuePaise: rs(5_000),
      setAsidePaise: rs(6_000),
      leftUntilSalaryPaise: rs(9_000),
      daysToSalary: 21,
      perDayPaise: 42_857,
    });
    expect(Math.round(s.perDayPaise / 100)).toBe(429);
  });
});

it('an investment entry never changes the quiz answer or the assessment (PRD §4.10 rule 10)', async () => {
  const u = await tracked();
  const answers = async () => {
    const res = await u.as('GET', '/profile/financial');
    expectContract(res, getFinancialProfile, 200);
    return res.body;
  };
  const before = await answers();
  const assessed = await assessmentsOf(u.id);
  await invest(u, 11_500);
  expect(await answers()).toEqual(before);
  expect(await assessmentsOf(u.id)).toEqual(assessed);
});

describe('the check-in’s "One win" and "One thing to try" (PRD §9.6 rule 2)', () => {
  /** A 7-day streak to Sunday 10 January, with whatever `extra` does on the Friday. */
  async function week(extra: (u: User) => Promise<void>, rupees = 100, noSpendOn: number[] = []) {
    await at('2027-01-04');
    const u = await tracked();
    for (let i = 0; i < 7; i += 1) {
      if (noSpendOn.includes(i)) await send(u, ev.noSpend(h));
      else await send(u, ev.create(h, expense(h, rs(rupees), { category: 'shopping' })));
      if (i === 4) await extra(u);
      if (i < 6) {
        h.clock.advance(DAY);
        await u.renew();
      }
    }
    const res = await u.as('GET', '/checkins/current');
    expectContract(res, getCurrentCheckin, 200);
    const cards = res.body.checkin.cards as { kind: string; [k: string]: unknown }[];
    return { u, cards, win: cards.find((c) => c.kind === 'win') };
  }
  const nothing = () => Promise.resolve();

  it('a goal deposit comes first, less what was taken out', async () => {
    const { win } = await week(
      async (u) => {
        const goal = await newGoal(u);
        await move(u, goal, 2_000);
        await move(u, goal, 500, 'withdrawal');
      },
      100,
      [2],
    );
    expect(win).toEqual({ kind: 'win', win: 'goal_deposit', amountPaise: rs(1_500), days: null });
  });

  it('then no-spend days', async () => {
    const { win } = await week(nothing, 100, [2, 3]);
    expect(win).toEqual({ kind: 'win', win: 'no_spend_days', amountPaise: null, days: 2 });
  });

  it('then a bucket within plan', async () => {
    const { win } = await week(nothing);
    expect(win).toEqual({ kind: 'win', win: 'bucket_within_plan', amountPaise: null, days: null });
  });

  it('"One thing to try" is the first of the member’s next steps', async () => {
    const { u, cards } = await week(nothing);
    const now = await u.as('GET', '/assessment');
    expectContract(now, getAssessment, 200);
    expect(now.body.steps.length).toBeGreaterThan(0);
    expect(cards.find((c) => c.kind === 'try_next')).toEqual({
      kind: 'try_next',
      step: now.body.steps[0].key,
    });
  });
});

it('with Plus off, a member without it is refused nothing and told nothing about it (PRD §12.3)', async () => {
  const u = await tracked();
  const entitlements = await u.as('GET', '/entitlements');
  expectContract(entitlements, getEntitlements, 200);
  expect(entitlements.body).toMatchObject({ plusEnabled: false, plus: { active: false } });
  const reads = [
    '/tracker/summary',
    '/plan/current',
    '/plan/history',
    '/goals',
    '/bills',
    '/coins',
    '/streak',
    '/badges',
    '/themes',
    '/statements',
    '/checkins/current',
    '/insights/summary',
    '/insights/money-type',
  ];
  for (const path of reads) {
    const res = await u.as('GET', path);
    expect(res.status, path).toBe(200);
    expect(JSON.stringify(res.body), path).not.toMatch(/\bplus|locked_?by|upgrade|premiumOnly/i);
  }
});

it('coins, streak and level sent by the phone are refused and change nothing (PRD §14.1 rule 2)', async () => {
  const u = await tracked();
  const coinsBefore = await h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, u.id));
  for (const claim of [
    { coins: 500 },
    { streak: 30 },
    { grade: 'A' },
    { identity: 'high_roller' },
  ]) {
    const res = await push(h, u, [ev.create(h, expense(h, rs(100), claim))]);
    expectContract(res, pushEntries, 200);
    expect(res.body.results[0], JSON.stringify(claim)).toMatchObject({
      status: 'rejected',
      code: 'invalid_entry',
    });
  }
  expect((await u.as('GET', '/entries')).body.changes).toEqual([]);
  expect((await u.as('GET', '/streak')).body.current).toBe(0);
  const coinsAfter = await h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, u.id));
  expect(coinsAfter).toEqual(coinsBefore);
});
