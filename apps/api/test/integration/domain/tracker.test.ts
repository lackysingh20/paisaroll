import { randomUUID } from 'node:crypto';
import {
  getFinancialProfile,
  getTrackerProfile,
  getTrackerSummary,
  listCycles,
  saveTrackerProfile,
  updateBalance,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { answers, insertEntry, newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
const MIN = 60_000;
const DAY = 86_400_000;

const summaryOf = async (u: User) => {
  const res = await u.as('GET', '/tracker/summary');
  expectContract(res, getTrackerSummary, 200);
  return res.body;
};

const coinRows = (userId: string) =>
  h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, userId));

describe('tracker setup (PRD §6.3)', () => {
  it('answers 404 tracker_not_set_up before setup', async () => {
    const u = await newUser(h);
    const checks = [
      { method: 'GET', path: '/tracker/profile', route: getTrackerProfile },
      { method: 'GET', path: '/tracker/summary', route: getTrackerSummary },
      { method: 'GET', path: '/cycles', route: listCycles },
      {
        method: 'PUT',
        path: '/tracker/balance',
        route: updateBalance,
        body: { amountPaise: rs(1_000) },
      },
    ];
    for (const c of checks) {
      const res = await u.as(c.method, c.path, c.body);
      expectContract(res, c.route, 404);
      expect(res.body.error.code).toBe('tracker_not_set_up');
    }
  });

  it('sets up after the quiz: profile, +50 coins once, and the money card', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    const res = await setUpTracker(u);
    expectContract(res, saveTrackerProfile, 200);
    expect(res.body).toMatchObject({
      salaryDay: 1,
      nextSalaryDay: null,
      balance: { amountPaise: rs(50_000) },
      trackingSince: '2026-12-06',
    });
    const got = await u.as('GET', '/tracker/profile');
    expectContract(got, getTrackerProfile, 200);
    expect(got.body).toEqual(res.body);

    // SH §13.3: +50 coins once; a later save earns nothing.
    expectContract(
      await u.as('PUT', '/tracker/profile', { salaryDay: 1 }),
      saveTrackerProfile,
      200,
    );
    const coins = await coinRows(u.id);
    expect(coins).toHaveLength(1);
    expect(coins[0]).toMatchObject({ type: 'earn', coins: 50, reason: 'tracker_setup' });

    // Parity plan: emergency ₹7,500 + investing ₹11,500 still to set aside; 26 days to 1 Jan.
    expect(await summaryOf(u)).toMatchObject({
      cycle: {
        start: '2026-12-01',
        end: '2026-12-31',
        nextSalaryDate: '2027-01-01',
        status: 'open',
        lateEntriesUntil: null,
      },
      balancePaise: rs(50_000),
      outdated: null,
      billsDuePaise: 0,
      setAsidePaise: rs(19_000),
      leftUntilSalaryPaise: rs(31_000),
      perDayPaise: Math.floor(rs(31_000) / 26),
      daysToSalary: 26,
      spentPaise: 0,
      incomePaise: 0,
      lifestyleLeftPaise: rs(7_500),
      beyondRollPaise: 0,
    });
  });

  it('needs a balance at setup, and takes it only through PUT /tracker/balance after', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    const noBalance = await u.as('PUT', '/tracker/profile', { salaryDay: 1 });
    expectContract(noBalance, saveTrackerProfile, 400);
    expect(noBalance.body.error.code).toBe('invalid_request');

    await setUpTracker(u);
    const again = await setUpTracker(u, { balancePaise: rs(10_000) });
    expectContract(again, saveTrackerProfile, 400);
    expect(again.body.error.code).toBe('invalid_request');
    expect((await summaryOf(u)).balancePaise).toBe(rs(50_000));
  });

  it('sets up on the skip path with a salary and no quiz (D2)', async () => {
    const u = await newUser(h);
    const noSalary = await setUpTracker(u);
    expectContract(noSalary, saveTrackerProfile, 400);
    expect(noSalary.body.error.code).toBe('invalid_request');

    expectContract(await setUpTracker(u, { salaryPaise: rs(40_000) }), saveTrackerProfile, 200);
    // A salary alone isn't a quiz: the answers stay hidden and there is no plan.
    const profile = await u.as('GET', '/profile/financial');
    expectContract(profile, getFinancialProfile, 404);
    expect(profile.body.error.code).toBe('quiz_not_taken');
    expect(await summaryOf(u)).toMatchObject({
      balancePaise: rs(50_000),
      setAsidePaise: 0,
      leftUntilSalaryPaise: rs(50_000),
      lifestyleLeftPaise: null,
      beyondRollPaise: 0,
    });
    expect(await coinRows(u.id)).toHaveLength(1);
  });
});

describe('the known salary on the tracker profile (PRD §4.3 rule 9; contract change, orchestrator)', () => {
  const salaryOf = async (u: User) => {
    const res = await u.as('GET', '/tracker/profile');
    expectContract(res, getTrackerProfile, 200);
    return res.body.salaryPaise;
  };

  it('is the salary given at setup on the skip path, though the quiz answers stay hidden', async () => {
    const u = await newUser(h);
    const setup = await setUpTracker(u, { salaryPaise: rs(40_000) });
    expectContract(setup, saveTrackerProfile, 200);
    expect(setup.body.salaryPaise).toBe(rs(40_000));
    expect(await salaryOf(u)).toBe(rs(40_000));
  });

  it("is the quiz's salary, follows a salary change, and is null once the salary is Not sure", async () => {
    const u = await newUser(h);
    const quiz = await takeQuiz(u);
    await setUpTracker(u);
    expect(await salaryOf(u)).toBe(rs(50_000));

    const change = await u.as('PUT', '/tracker/profile', { salaryDay: 1, salaryPaise: rs(60_000) });
    expectContract(change, saveTrackerProfile, 200);
    expect(change.body.salaryPaise).toBe(rs(60_000));

    const version = (await u.as('GET', '/profile/financial')).body.version as number;
    expect(quiz.status).toBe(200);
    expect((await takeQuiz(u, { salary: null }, version)).status).toBe(200);
    expect(await salaryOf(u)).toBeNull();
  });
});

describe('money card (PRD §6.18; engine-spec §11)', () => {
  it('counts spends, income and refunds, and shows lifestyle spend beyond the Roll (D5)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    h.clock.advance(MIN); // entries logged after the balance was set move it
    const on = '2026-12-06';
    await insertEntry(h, u.id, { amountPaise: rs(1_000), category: 'food', entryDate: on });
    await insertEntry(h, u.id, { amountPaise: rs(3_000), category: 'eating_out', entryDate: on });
    await insertEntry(h, u.id, {
      type: 'income',
      amountPaise: rs(2_000),
      incomeKind: 'bonus',
      entryDate: on,
    });
    await insertEntry(h, u.id, {
      type: 'income',
      amountPaise: rs(500),
      incomeKind: 'refund',
      category: 'eating_out',
      entryDate: on,
    });

    // Eating out is lifestyle (CL 61); the refund lowers its spend and isn't income.
    expect(await summaryOf(u)).toMatchObject({
      balancePaise: rs(48_500),
      spentPaise: rs(3_500),
      incomePaise: rs(2_000),
      setAsidePaise: rs(19_000),
      leftUntilSalaryPaise: rs(29_500),
      perDayPaise: Math.floor(rs(29_500) / 26),
      lifestyleLeftPaise: rs(5_000),
      beyondRollPaise: 0,
    });

    // Lifestyle ₹8,500 against ₹5,000 planned: the ₹2,500 Roll covers part, ₹1,000 is beyond it.
    await insertEntry(h, u.id, { amountPaise: rs(6_000), category: 'shopping', entryDate: on });
    expect(await summaryOf(u)).toMatchObject({
      balancePaise: rs(42_500),
      spentPaise: rs(9_500),
      lifestyleLeftPaise: rs(-1_000),
      beyondRollPaise: rs(1_000),
    });
  });

  it('leaves planned investing out of the set-aside when the config turns it off', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    await h.pool.query(
      `update app_config set values = values || '{"tracker.reserve_planned_investing": false}'::jsonb`,
    );
    expect(await summaryOf(u)).toMatchObject({
      setAsidePaise: rs(7_500),
      leftUntilSalaryPaise: rs(42_500),
    });
  });

  it('goes stale after 8 days with nothing logged; a new balance clears it (SH §10.6)', async () => {
    const quiet = await newUser(h);
    const active = await newUser(h);
    for (const u of [quiet, active]) {
      await takeQuiz(u);
      await setUpTracker(u);
    }
    await insertEntry(h, active.id, {
      amountPaise: rs(100),
      entryDate: '2026-12-10',
      at: new Date('2026-12-10T06:00:00.000Z'),
    });

    h.clock.advance(7 * DAY);
    await quiet.renew();
    expect((await summaryOf(quiet)).outdated).toBeNull();
    h.clock.advance(DAY);
    await quiet.renew();
    await active.renew();
    expect((await summaryOf(quiet)).outdated).toBe('stale');
    expect((await summaryOf(active)).outdated).toBeNull();

    const res = await quiet.as('PUT', '/tracker/balance', { amountPaise: rs(45_000) });
    expectContract(res, updateBalance, 200);
    expect(res.body).toMatchObject({
      balancePaise: rs(45_000),
      balanceUpdatedAt: h.clock.now().toISOString(),
      outdated: null,
    });
  });

  it('adds salary only when an expense was logged in the 5 days before salary day (SH §10.7)', async () => {
    const quiet = await newUser(h);
    const active = await newUser(h);
    for (const u of [quiet, active]) {
      await takeQuiz(u);
      await setUpTracker(u);
    }
    await insertEntry(h, active.id, {
      amountPaise: rs(1_000),
      entryDate: '2026-12-29',
      at: new Date('2026-12-29T06:00:00.000Z'),
    });

    h.clock.set('2027-01-02T04:30:00.000Z');
    await quiet.renew();
    await active.renew();
    expect(await summaryOf(quiet)).toMatchObject({
      balancePaise: rs(50_000),
      outdated: 'salary_not_credited',
    });
    expect(await summaryOf(active)).toMatchObject({
      cycle: { start: '2027-01-01', end: '2027-01-31' },
      balancePaise: rs(50_000 - 1_000 + 50_000),
      outdated: null,
    });
  });

  it('counts a "No spend today" tap in the 5 days before salary day, even a cleared one (CL 33, CL 70; D-24)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    // Before the look-back (27–31 Dec), so only the tap can make the credit due.
    await insertEntry(h, u.id, {
      amountPaise: rs(1_000),
      entryDate: '2026-12-20',
      at: new Date('2026-12-20T06:00:00.000Z'),
    });
    await h.db.insert(schema.noSpendDays).values({
      id: randomUUID(),
      userId: u.id,
      day: '2026-12-28',
      occurredAtCorrected: new Date('2026-12-28T06:00:00.000Z'),
      cancelledAt: new Date('2026-12-28T12:00:00.000Z'),
    });

    h.clock.set('2027-01-02T04:30:00.000Z');
    await u.renew();
    expect(await summaryOf(u)).toMatchObject({
      balancePaise: rs(50_000 - 1_000 + 50_000),
      outdated: null,
    });
  });

  it('credits a salary change from the next salary day, not the one it was saved on (engine-spec §11.3 rule 3)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const logSpend = (on: string) =>
      insertEntry(h, u.id, {
        amountPaise: rs(1_000),
        entryDate: on,
        at: new Date(`${on}T06:00:00.000Z`),
      });
    await logSpend('2026-12-29');

    // Saved on salary day 1 Jan, after that day's credit: 1 Jan still credits ₹50,000.
    h.clock.set('2027-01-01T04:30:00.000Z');
    await u.renew();
    const raised = await u.as('PUT', '/profile/financial', {
      answers: answers({ salary: 80_000 }),
      source: 'plan_inputs',
      baseVersion: 1,
    });
    expect(raised.status).toBe(200);
    expect((await summaryOf(u)).balancePaise).toBe(rs(50_000 - 1_000 + 50_000));

    await logSpend('2027-01-29');
    h.clock.set('2027-02-02T04:30:00.000Z');
    await u.renew();
    expect((await summaryOf(u)).balancePaise).toBe(rs(50_000 - 1_000 + 50_000 - 1_000 + 80_000));
  });

  it("never shows another user's money", async () => {
    const a = await newUser(h);
    const b = await newUser(h);
    for (const u of [a, b]) {
      await takeQuiz(u);
      await setUpTracker(u);
    }
    h.clock.advance(MIN);
    await insertEntry(h, a.id, { amountPaise: rs(4_000), entryDate: '2026-12-06' });
    expect((await summaryOf(a)).spentPaise).toBe(rs(4_000));
    expect(await summaryOf(b)).toMatchObject({ spentPaise: 0, balancePaise: rs(50_000) });
  });
});

describe('salary day and cycles (SH §10.7)', () => {
  it('keeps the current cycle when the salary day changes and applies it from the next (Proposed)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const moved = await u.as('PUT', '/tracker/profile', { salaryDay: 15 });
    expectContract(moved, saveTrackerProfile, 200);
    expect(moved.body).toMatchObject({ salaryDay: 1, nextSalaryDay: 15 });
    expect((await summaryOf(u)).cycle).toMatchObject({ start: '2026-12-01', end: '2026-12-31' });

    const back = await u.as('PUT', '/tracker/profile', { salaryDay: 1 });
    expect(back.body).toMatchObject({ salaryDay: 1, nextSalaryDay: null });
  });

  it('lists every cycle since tracking started, newest first, with the late-entry window (CL 63)', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u);
    const first = await u.as('GET', '/cycles');
    expectContract(first, listCycles, 200);
    expect(first.body.cycles).toEqual([
      {
        start: '2026-12-01',
        end: '2026-12-31',
        nextSalaryDate: '2027-01-01',
        status: 'open',
        lateEntriesUntil: null,
      },
    ]);

    h.clock.set('2027-02-10T04:30:00.000Z');
    await u.renew();
    const later = await u.as('GET', '/cycles');
    expectContract(later, listCycles, 200);
    expect(later.body.cycles).toEqual([
      {
        start: '2027-02-01',
        end: '2027-02-28',
        nextSalaryDate: '2027-03-01',
        status: 'open',
        lateEntriesUntil: null,
      },
      {
        start: '2027-01-01',
        end: '2027-01-31',
        nextSalaryDate: '2027-02-01',
        status: 'closed',
        lateEntriesUntil: '2027-02-07',
      },
      {
        start: '2026-12-01',
        end: '2026-12-31',
        nextSalaryDate: '2027-01-01',
        status: 'closed',
        lateEntriesUntil: '2027-01-07',
      },
    ]);
  });
});

describe('skip path goal set-aside (PRD §6.18 rule 5; owner, 2026-12-14)', () => {
  const goal = async (u: User, extra: Record<string, unknown> = {}) => {
    const res = await u.as('POST', '/goals', {
      kind: 'custom',
      tile: 'new_phone',
      name: 'New phone',
      targetPaise: rs(15_000),
      targetDate: '2027-06-06',
      ...extra,
    });
    expect(res.status).toBe(201);
    return res.body.id as string;
  };
  const move = async (u: User, goalId: string, rupees: number, direction = 'deposit') => {
    const res = await u.as(
      'POST',
      `/goals/${goalId}/deposits`,
      {
        direction,
        amountPaise: rs(rupees),
        depositDate: new Date(h.clock.now().getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10),
      },
      { 'idempotency-key': randomUUID() },
    );
    expect(res.status).toBe(201);
  };
  const setAside = async (u: User) => {
    const s = await summaryOf(u);
    expect(s.leftUntilSalaryPaise).toBe(
      Math.max(0, s.balancePaise - s.billsDuePaise - s.setAsidePaise),
    );
    return s.setAsidePaise;
  };

  it("sets aside each custom goal's monthly saving, fixed at the cycle start, less this cycle's deposits", async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryPaise: rs(40_000) }); // salary day 1: the cycle began 2026-12-01
    expect(await setAside(u)).toBe(0);

    // Created 2026-12-06 for 2027-06-06: 6 months, ₹2,500 a month (engine-spec G-1).
    const phone = await goal(u);
    expect(await setAside(u)).toBe(rs(2_500));
    await move(u, phone, 1_000);
    expect(await setAside(u)).toBe(rs(1_500)); // not recomputed from the new saved amount
    await move(u, phone, 400, 'withdrawal');
    expect(await setAside(u)).toBe(rs(1_900));
    await move(u, phone, 5_000);
    expect(await setAside(u)).toBe(0); // floored per goal

    // A second goal adds its own; one past its saving doesn't offset it.
    await goal(u, { name: 'Trip', tile: 'trip', targetPaise: rs(6_000), targetDate: '2027-02-06' });
    expect(await setAside(u)).toBe(rs(3_000)); // ₹6,000 over 2 months

    // Next cycle (2027-01-01): saved before it counts. Phone: (15,000 − 5,600) ÷ 6 = ₹1,567;
    // trip: 6,000 ÷ 2 = ₹3,000.
    h.clock.advance(27 * DAY);
    await u.renew();
    expect(await setAside(u)).toBe(rs(1_567) + rs(3_000));
  });

  it('uses the plan, not the goals, once the quiz is taken', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryPaise: rs(50_000) });
    await goal(u);
    expect(await setAside(u)).toBe(rs(2_500));
    await takeQuiz(u);
    // The parity plan: Emergency ₹7,500 + Investing ₹11,500.
    expect(await setAside(u)).toBe(rs(19_000));
  });
});
