import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/allocation';
import {
  moneyType,
  overallGrade,
  reportCard,
  GRADE_CONFIG,
  type CycleExpense,
  type MoneyTypeInput,
  type PastCycle,
} from '../../src/analytics';
import { rollUp, type CategoryId } from '../../src/categories';
import { addDays, addMonths, localDate as d, type LocalDate } from '../../src/dates';
import { emi } from '../../src/emi';
import {
  dailyTarget,
  goalRewardCheck,
  milestonesCrossed,
  monthlyTarget,
  monthsLeft,
  rewardReversalDue,
} from '../../src/goals';
import {
  buyFreeze,
  closeDay,
  coinBalance,
  coinLots,
  earn,
  expireDue,
  noSpendCheck,
  referralCheck,
  reverse,
  spend,
  COIN_EXPIRY_MONTHS,
  type CoinEarnReason,
  type CoinEntry,
  type CoinLedger,
  type StreakState,
} from '../../src/habits';
import { daysOfWork, vsUsual } from '../../src/insights';
import {
  amountToWords,
  formatInr,
  formatInrCompact,
  paise,
  rupees as R,
  type Paise,
} from '../../src/money';
import { parseEntries } from '../../src/parser';
import { attributeCycle } from '../../src/roll';
import {
  currentBalance,
  cycleOf,
  entryDateStatus,
  leftUntilSalary,
  perDay,
} from '../../src/tracker';

// engine-spec §17.8, §17.10 and §17.12–17.15, one test per vector ID, with the spec's inputs and
// expected values. Where the spec records a split between WS1 and the spec (§20 D-items), the test
// asserts WS1's value and names the D-item. Never edit an expected value to make a test pass.
//
// Covered in other files: S-15 (no-spend.test.ts); T-4, T-5, T-5a and T-10 … T-15
// (tracker.test.ts); P-13, P-15, P-18 (parser.test.ts); CAT-1 and CAT-3 (categories.test.ts);
// GR-1, GR-1a (grade.test.ts); DM-1 (buckets.test.ts); F-2, F-3 (money.test.ts). C-2's cleared-day
// cases (CL 75) are in no-spend.test.ts.
//
// Not engine behaviour: S-11 (turning a save time into its IST date is the caller's; the engine
// takes LocalDate) and T-16's monthly-read flag, money type and grade lock (WS6 builds the monthly
// read and stores the locked results; WS-6 brief item 12).

// ---------------------------------------------------------------------------------------------
// §17.8 D5 and D6

describe('§17.8 D5: lifestyle overspend draws the Roll (§5.5)', () => {
  // Baseline, Scenario 1: S ₹60,000, M ₹30,000, E ₹0, R ₹0.
  const base = allocate({
    salary: R(60_000),
    mandatory: R(30_000),
    emergencyOpening: R(0),
    rollOpening: R(0),
  });
  const d5 = (
    essentials: number,
    lifestyle: number,
    plan = base,
    opening = R(0),
    mandatory = 30_000,
  ) =>
    attributeCycle({
      essentialsPlanned: R(mandatory),
      essentialsActual: R(essentials),
      lifestylePlanned: plan.lifestyle,
      lifestyleActual: R(lifestyle),
      rollOpening: opening,
      rollContribution: plan.roll,
    });
  const row = (r: ReturnType<typeof d5>) => ({
    essentialsOverspend: r.essentialsOverspend,
    rollDrawdown: r.rollDrawdown,
    excess: r.excess,
    rollClosing: r.rollClosing,
  });
  const exp = (over: number, draw: number, excess: number, closing: number) => ({
    essentialsOverspend: R(over),
    rollDrawdown: R(draw),
    excess: R(excess),
    rollClosing: R(closing),
  });

  it('baseline plan: emergency ₹9,000, lifestyle ₹6,000, Roll ₹3,000, investment ₹12,000', () => {
    expect(base).toMatchObject({
      emergency: R(9_000),
      lifestyle: R(6_000),
      roll: R(3_000),
      investment: R(12_000),
    });
  });

  it.each([
    ['D5-1', 30_000, 5_000, exp(0, 0, 0, 3_000)],
    ['D5-2', 30_000, 6_000, exp(0, 0, 0, 3_000)],
    ['D5-3', 30_000, 8_000, exp(0, 2_000, 0, 1_000)],
    ['D5-4', 30_000, 10_500, exp(0, 3_000, 1_500, 0)],
    ['D5-5', 33_000, 6_000, exp(3_000, 0, 0, 3_000)],
    ['D5-6', 27_000, 8_000, exp(0, 2_000, 0, 1_000)],
  ] as const)('%s', (_id, essentials, lifestyle, expected) => {
    expect(row(d5(essentials, lifestyle))).toEqual(expected);
  });

  it('D5-7: Scenario 15 (E ₹3,60,000, R ₹0), lifestyle ₹14,000', () => {
    const plan = allocate({
      salary: R(60_000),
      mandatory: R(30_000),
      emergencyOpening: R(3_60_000),
      rollOpening: R(0),
    });
    expect(plan).toMatchObject({ lifestyle: R(6_000), roll: R(6_000) });
    expect(row(d5(30_000, 14_000, plan))).toEqual(exp(0, 6_000, 2_000, 0));
  });

  it('D5-8: Scenario 5 (E ₹3,60,000, R ₹60,000), lifestyle ₹21,000', () => {
    const plan = allocate({
      salary: R(60_000),
      mandatory: R(30_000),
      emergencyOpening: R(3_60_000),
      rollOpening: R(60_000),
    });
    expect(plan.roll).toBe(R(0));
    expect(row(d5(30_000, 21_000, plan, R(60_000)))).toEqual(exp(0, 15_000, 0, 45_000));
  });
});

describe('§17.8 D6 and CL 33: streak, freeze and no-spend days', () => {
  const s = (current: number, freezesHeld: number): StreakState => ({
    current,
    best: current,
    freezesHeld,
  });

  it('S-1: an entry on day 7 extends the streak to 7 and the weekly reward is due (20 coins)', () => {
    const r = closeDay(s(6, 0), true);
    expect(r).toMatchObject({ outcome: 'extended', state: { current: 7 }, weekCompleted: true });
    expect(earn([], { reason: 'streak_week', on: d('2026-12-07'), id: 'w' }).coins).toBe(20);
  });

  it('S-2: a missed day uses the held freeze; the next active day is 7 and earns the reward', () => {
    const r = closeDay(s(6, 1), false);
    expect(r).toMatchObject({ outcome: 'frozen', state: { current: 6, freezesHeld: 0 } });
    expect(closeDay(r.state, true)).toMatchObject({ state: { current: 7 }, weekCompleted: true });
  });

  it('S-3: a missed day with no freeze breaks the streak; there is no repair', () => {
    expect(closeDay(s(6, 0), false)).toMatchObject({ outcome: 'broken', state: { current: 0 } });
  });

  it('S-4: with no streak running, a missed day is idle and no freeze is used', () => {
    expect(closeDay(s(0, 2), false)).toMatchObject({ outcome: 'idle', state: { freezesHeld: 2 } });
  });

  it('S-5: three missed days from 10 with 2 freezes: frozen, frozen, broken', () => {
    let st = s(10, 2);
    const outcomes = [];
    for (let i = 0; i < 3; i++) {
      const r = closeDay(st, false);
      outcomes.push(r.outcome);
      st = r.state;
    }
    expect(outcomes).toEqual(['frozen', 'frozen', 'broken']);
    expect(st).toMatchObject({ current: 0, freezesHeld: 0 });
  });

  it('S-6: buying a freeze with 50 coins: 2 held and a −50 streak_freeze spend', () => {
    const on = d('2026-12-06');
    const ledger: CoinLedger = [earn([], { reason: 'tracker_setup', on, id: 'e1' }).entry!];
    const r = buyFreeze(s(3, 1), coinBalance(ledger));
    expect(r).toMatchObject({ ok: true, state: { freezesHeld: 2 }, coins: 50 });
    expect(spend(ledger, { amount: 50, on, id: 's1', reason: 'streak_freeze' })).toEqual({
      ok: true,
      entry: { id: 's1', type: 'spend', reason: 'streak_freeze', amount: -50, on },
    });
  });

  it('S-7: two freezes held: max_held', () => {
    expect(buyFreeze(s(3, 2), 500)).toEqual({ ok: false, reason: 'max_held' });
  });

  it('S-8: 49 coins: insufficient_coins', () => {
    expect(buyFreeze(s(3, 0), 49)).toEqual({ ok: false, reason: 'insufficient_coins' });
  });

  // The spec uses S-9 and S-10 twice (§17.8); the re-close pair comes first.
  it('S-9 (re-close): day 7 closed broken, then closed again with the late entry: extended, 7', () => {
    const before = s(6, 0);
    expect(closeDay(before, false).outcome).toBe('broken');
    expect(closeDay(before, true)).toMatchObject({
      outcome: 'extended',
      state: { current: 7 },
      weekCompleted: true,
    });
  });

  it('S-10 (re-close): day 7 closed frozen, then closed again: extended, the freeze returned', () => {
    const before = s(6, 1);
    expect(closeDay(before, false).state.freezesHeld).toBe(0);
    expect(closeDay(before, true)).toMatchObject({
      outcome: 'extended',
      state: { current: 7, freezesHeld: 1 },
    });
  });

  it('S-9 (logged date): an expense dated D, logged on D+1, does not make D a streak day', () => {
    const D = d('2026-12-06');
    const entries = [{ on: D, loggedOn: addDays(D, 1) }];
    const active = entries.some((e) => e.loggedOn === D); // §12.2 rule 2: the logged date counts
    expect(closeDay(s(4, 0), active)).toMatchObject({ outcome: 'broken', state: { current: 0 } });
  });

  it('S-10 (no-spend tap): "No spend today" on D with no expense: extended and 5 coins', () => {
    const D = d('2026-12-06');
    expect(noSpendCheck({ day: D, today: D, expenseDays: [] })).toEqual({ ok: true });
    expect(closeDay(s(4, 0), true).outcome).toBe('extended');
    expect(earn([], { reason: 'no_spend_day', on: D, id: 'n1' }).coins).toBe(5);
  });

  it('S-12: marking D on D+1 is refused (not_today)', () => {
    const D = d('2026-12-06');
    expect(noSpendCheck({ day: D, today: addDays(D, 1), expenseDays: [] })).toEqual({
      ok: false,
      reason: 'not_today',
    });
  });

  it('S-13: a tap on a day that already has an expense is refused (has_expenses)', () => {
    const D = d('2026-12-06');
    expect(noSpendCheck({ day: D, today: D, expenseDays: [D] })).toEqual({
      ok: false,
      reason: 'has_expenses',
    });
  });

  it('S-14: a second tap on D pays nothing more', () => {
    const D = d('2026-12-06');
    const first = earn([], { reason: 'no_spend_day', on: D, id: 'n1' });
    expect(earn([first.entry!], { reason: 'no_spend_day', on: D, id: 'n2' })).toEqual({
      coins: 0,
      entry: null,
      limit: 'per_day',
    });
  });
});

// ---------------------------------------------------------------------------------------------
// §17.10 Tracker

describe('§17.10 tracker', () => {
  it('T-1: cycleOf(2026-02-27, 31)', () => {
    expect(cycleOf(d('2026-02-27'), 31)).toEqual({
      start: '2026-01-31',
      end: '2026-02-27',
      nextSalary: '2026-02-28',
    });
  });

  it('T-2: cycleOf(2026-02-28, 31)', () => {
    expect(cycleOf(d('2026-02-28'), 31)).toEqual({
      start: '2026-02-28',
      end: '2026-03-30',
      nextSalary: '2026-03-31',
    });
  });

  it('T-3: cycleOf(2028-02-29, 30)', () => {
    expect(cycleOf(d('2028-02-29'), 30)).toMatchObject({
      start: '2028-02-29',
      nextSalary: '2028-03-30',
    });
  });

  it('T-6: backdated spend is already in the typed balance: ₹20,700', () => {
    const t = (hh: number, mm = 0) => (hh * 60 + mm) * 60_000;
    const day = (s: string) => Date.parse(`${s}T00:00:00Z`);
    const r = currentBalance({
      balance: { amount: R(20_000), setOn: d('2026-12-01'), setAt: day('2026-12-01') + t(10) },
      salary: R(50_000),
      salaryDay: 1,
      today: d('2026-12-04'),
      entries: [
        {
          kind: 'expense',
          amount: R(500),
          on: d('2026-11-30'),
          loggedOn: d('2026-12-02'),
          loggedAt: day('2026-12-02') + t(9),
        },
        {
          kind: 'expense',
          amount: R(300),
          on: d('2026-12-01'),
          loggedOn: d('2026-12-01'),
          loggedAt: day('2026-12-01') + t(12),
        },
        {
          kind: 'income',
          amount: R(1_000),
          on: d('2026-12-03'),
          loggedOn: d('2026-12-03'),
          loggedAt: day('2026-12-03') + t(9),
        },
      ],
    });
    expect(r.balance).toBe(R(20_700));
  });

  it('T-7: balance set 8 days ago with no entries since: outdated', () => {
    // Salary day 15, so no salary day falls in between and only the 8-day rule applies.
    const at = (today: string) =>
      currentBalance({
        balance: { amount: R(10_000), setOn: d('2026-11-28'), setAt: 0 },
        salary: R(50_000),
        salaryDay: 15,
        today: d(today),
        entries: [],
      }).outdated;
    expect(at('2026-12-06')).toBe(true);
    expect(at('2026-12-05')).toBe(false);
  });

  it('T-8: ₹9,000 left on 2026-12-06, salary day 1: 26 days, ₹346.15 a day (shown ₹346)', () => {
    const r = perDay(R(9_000), d('2026-12-06'), 1);
    expect(r).toEqual({ perDay: paise(346_15), daysToSalary: 26, updateBalance: false });
    expect(formatInr(r.perDay)).toBe('₹346');
  });

  it('T-9: −₹500 left: ₹0 a day and "Update your balance"', () => {
    const left = leftUntilSalary({
      balance: R(1_000),
      billsDue: R(1_500),
      setAsideRemaining: R(0),
    });
    expect(left).toBe(R(-500));
    expect(perDay(left, d('2026-12-06'), 1)).toMatchObject({ perDay: R(0), updateBalance: true });
  });

  it('T-16: a late Eating out entry recomputes the closed cycle and moves the Roll opening (G27)', () => {
    const closedCycle = (lifestyle: number) =>
      attributeCycle({
        essentialsPlanned: R(20_000),
        essentialsActual: R(20_000),
        lifestylePlanned: R(5_000),
        lifestyleActual: R(lifestyle),
        rollOpening: R(0),
        rollContribution: R(2_500),
      });
    const atClose = closedCycle(6_000);
    expect(atClose).toMatchObject({ rollDrawdown: R(1_000), rollClosing: R(1_500) });

    // Salary day 1: the cycle closed on 2026-12-01; the entry arrives on day 3.
    expect(entryDateStatus(d('2026-11-20'), d('2026-12-03'), 1)).toBe('late_closed');
    expect(rollUp([{ category: 'eating_out', amount: R(800) }]).lifestyle).toBe(R(800));

    const recomputed = closedCycle(6_000 + 800);
    expect(recomputed).toMatchObject({ rollDrawdown: R(1_800), rollClosing: R(700) });
    // The current cycle's Roll opening is the closed cycle's closing: ₹1,500 → ₹700 (PROPOSED).
    expect([atClose.rollClosing, recomputed.rollClosing]).toEqual([R(1_500), R(700)]);
  });
});

// ---------------------------------------------------------------------------------------------
// §17.12 Coins, goals, referrals

describe('§17.12 coins', () => {
  const on = d('2026-12-06');
  const grow = (ledger: CoinLedger, ...rs: ReturnType<typeof earn>[]): CoinLedger => [
    ...ledger,
    ...rs.map((r) => r.entry!),
  ];
  const earnEntry = (
    id: string,
    amount: number,
    onDay: string,
    reason: CoinEarnReason = 'goal_achieved',
  ): CoinEntry => ({
    id,
    type: 'earn',
    reason,
    amount,
    on: d(onDay),
    expiresOn: addMonths(d(onDay), COIN_EXPIRY_MONTHS),
  });
  const spent = (ledger: CoinLedger, amount: number, day: LocalDate, id: string): CoinLedger => {
    const r = spend(ledger, { amount, on: day, id, reason: 'wrap_theme' });
    if (!r.ok) throw new Error(r.reason);
    return [...ledger, r.entry];
  };

  it('C-1: 190 habit coins today, then the weekly streak reward: 10 coins, daily_cap', () => {
    let ledger: CoinLedger = [];
    for (const ref of ['a', 'b', 'c'])
      ledger = grow(
        ledger,
        earn(ledger, { reason: 'lifestyle_within_plan', on, id: `l${ref}`, ref }),
      );
    for (const ref of ['a', 'b'])
      ledger = grow(ledger, earn(ledger, { reason: 'balance_fresh', on, id: `b${ref}`, ref }));
    expect(coinBalance(ledger)).toBe(190);
    expect(earn(ledger, { reason: 'streak_week', on, id: 'w' })).toMatchObject({
      coins: 10,
      limit: 'daily_cap',
    });
  });

  it('C-2: the 9th no-spend day in a calendar month earns 0 (per_month)', () => {
    let ledger: CoinLedger = [];
    for (let i = 1; i <= 8; i++)
      ledger = grow(
        ledger,
        earn(ledger, { reason: 'no_spend_day', on: d(`2026-12-0${i}`), id: `n${i}` }),
      );
    expect(earn(ledger, { reason: 'no_spend_day', on: d('2026-12-09'), id: 'n9' })).toEqual({
      coins: 0,
      entry: null,
      limit: 'per_month',
    });
  });

  it('C-3: earned 2026-12-06, expires 2027-12-06; that day the job expires what is left', () => {
    const e = earn([], { reason: 'tracker_setup', on, id: 'e1' }).entry!;
    expect(e.expiresOn).toBe('2027-12-06');
    const ledger = spent([e], 20, d('2027-01-01'), 's1');
    expect(expireDue(ledger, d('2027-12-05'), (id) => `x-${id}`)).toEqual([]);
    expect(expireDue(ledger, d('2027-12-06'), (id) => `x-${id}`)).toEqual([
      { id: 'x-e1', type: 'expire', reason: 'expiry', amount: -30, on: '2027-12-06', ref: 'e1' },
    ]);
  });

  it('C-4: earned 2028-02-29, expires 2029-02-28', () => {
    expect(
      earn([], { reason: 'tracker_setup', on: d('2028-02-29'), id: 'e1' }).entry!.expiresOn,
    ).toBe('2029-02-28');
  });

  it('C-5: lots A 50 (Jan) and B 100 (Mar); spending 70 leaves A 0, B 80', () => {
    const ledger = spent(
      [earnEntry('A', 50, '2026-01-10'), earnEntry('B', 100, '2026-03-10')],
      70,
      d('2026-06-01'),
      's1',
    );
    expect(coinLots(ledger).map((l) => [l.id, l.remaining])).toEqual([
      ['A', 0],
      ['B', 80],
    ]);
  });

  it('C-6: reward 250, spend 200, goal deleted 10 days later: reverse 50, balance 0 (CL 34)', () => {
    const R1 = earn([], { reason: 'goal_achieved', on, id: 'R', ref: 'goal-1' }).entry!;
    const ledger = spent([R1], 200, on, 's1');
    expect(rewardReversalDue(on, addDays(on, 10))).toBe(true);
    const r = reverse(ledger, { earnId: 'R', on: addDays(on, 10), id: 'v1' });
    expect(r.coins).toBe(50);
    expect(coinBalance([...ledger, r.entry!])).toBe(0);
  });

  it('C-7: lots A 100 and reward R 250; spend 200 takes A 100 and R 100; reversal takes R’s 150', () => {
    const ledger = spent(
      [earnEntry('A', 100, '2026-06-01', 'tracker_setup'), earnEntry('R', 250, '2026-12-06')],
      200,
      on,
      's1',
    );
    expect(coinLots(ledger).map((l) => [l.id, l.remaining])).toEqual([
      ['A', 0],
      ['R', 150],
    ]);
    const r = reverse(ledger, { earnId: 'R', on, id: 'v1' });
    expect(r.coins).toBe(150);
    expect(coinBalance([...ledger, r.entry!])).toBe(0);
  });

  it('C-8: 80 coins, 60 of them expired: spending 50 fails', () => {
    const ledger = [
      earnEntry('A', 60, '2025-11-01', 'tracker_setup'),
      earnEntry('B', 20, '2026-11-15', 'first_goal'),
    ];
    expect(coinBalance(ledger)).toBe(80);
    expect(spend(ledger, { amount: 50, on, id: 's1', reason: 'wrap_theme' })).toEqual({
      ok: false,
      reason: 'insufficient_coins',
    });
  });
});

describe('§17.12 goals', () => {
  const today = d('2026-12-06');
  const target = (t: number, saved: number, by: string) =>
    monthlyTarget({ target: R(t), saved: R(saved), today, by: d(by) });

  it('G-1: ₹15,000 from 0 in 6 months: ₹2,500 a month, ₹83 a day', () => {
    const m = target(15_000, 0, '2027-06-06');
    expect([m, dailyTarget(m)]).toEqual([R(2_500), R(83)]);
  });

  it('G-2: ₹15,000 with ₹6,000 saved, 4 months: ₹2,250, ₹75', () => {
    const m = target(15_000, 6_000, '2027-04-06');
    expect([m, dailyTarget(m)]).toEqual([R(2_250), R(75)]);
  });

  it('G-3: ₹10,000 from 0 in 3 months: ₹3,334 (rounded up), ₹111', () => {
    const m = target(10_000, 0, '2027-03-06');
    expect([m, dailyTarget(m)]).toEqual([R(3_334), R(111)]);
  });

  it('G-4: from 2026-12-06, by 2027-06-06 is 6 months and by 2027-06-07 is 7', () => {
    expect(monthsLeft(today, d('2027-06-06'))).toBe(6);
    expect(monthsLeft(today, d('2027-06-07'))).toBe(7);
  });

  it('G-5: ₹2,400 → ₹5,100 of ₹10,000 crosses 25% and 50%', () => {
    expect(milestonesCrossed(R(2_400), R(5_100), R(10_000))).toEqual([25, 50]);
  });

  const check = (over: Partial<Parameters<typeof goalRewardCheck>[0]> = {}) =>
    goalRewardCheck({
      goalCreatedOn: d('2026-10-01'),
      target: R(15_000),
      depositDates: ['2026-10-05', '2026-10-20', '2026-11-05', '2026-11-20'].map(d),
      balance: { amount: R(20_000), setOn: today },
      today,
      ...over,
    }).failed;

  it('G-6: created 2026-11-06 passes on 2026-12-06; created 2026-11-07 is goal_too_new', () => {
    expect(check({ goalCreatedOn: d('2026-11-06') })).toEqual([]);
    expect(check({ goalCreatedOn: d('2026-11-07') })).toEqual(['goal_too_new']);
  });

  it('G-7: target ₹1,999 is target_too_small', () => {
    expect(check({ target: R(1_999) })).toEqual(['target_too_small']);
  });

  it('G-8: 4 deposits on 3 different days is too_few_deposits', () => {
    expect(
      check({ depositDates: ['2026-10-05', '2026-10-05', '2026-11-05', '2026-11-20'].map(d) }),
    ).toEqual(['too_few_deposits']);
  });

  it('G-9: balance set 8 days ago, ₹14,999 for ₹15,000 (WS1 keeps balance_below_goal, D-23)', () => {
    // The spec drops balance_below_goal (CL 40, Proposed, Q13); WS1 keeps it until sign-off.
    expect(check({ balance: { amount: R(14_999), setOn: addDays(today, -8) } })).toEqual([
      'balance_not_recent',
      'balance_below_goal',
    ]);
  });

  it('G-10: reward 2026-12-06; target lowered 2027-01-05 reverses it, 2027-01-06 does not', () => {
    expect(rewardReversalDue(today, d('2027-01-05'))).toBe(true);
    expect(rewardReversalDue(today, d('2027-01-06'))).toBe(false);
  });
});

describe('§17.12 referrals', () => {
  const friend = { phoneNew: true, deviceNew: true, integrityPassed: true, setupFinished: true };

  it('RF-1: new phone, new device, attestation passed, setup finished: eligible, 100 coins', () => {
    expect(referralCheck(friend)).toEqual({ eligible: true, failed: [] });
    expect(earn([], { reason: 'referral', on: d('2026-12-06'), id: 'r1', ref: 'u1' }).coins).toBe(
      100,
    );
  });

  it('RF-2: a device seen before: device_seen', () => {
    expect(referralCheck({ ...friend, deviceNew: false })).toEqual({
      eligible: false,
      failed: ['device_seen'],
    });
  });

  it('RF-3: the 6th qualified friend in a calendar month earns 0 (per_month)', () => {
    let ledger: CoinLedger = [];
    for (let i = 1; i <= 5; i++) {
      const r = earn(ledger, {
        reason: 'referral',
        on: d(`2026-12-0${i}`),
        id: `r${i}`,
        ref: `u${i}`,
      });
      ledger = [...ledger, r.entry!];
    }
    expect(earn(ledger, { reason: 'referral', on: d('2026-12-20'), id: 'r6', ref: 'u6' })).toEqual({
      coins: 0,
      entry: null,
      limit: 'per_month',
    });
  });
});

// ---------------------------------------------------------------------------------------------
// §17.13 Insights

describe('§17.13 days of work and vs usual', () => {
  it('IN-1: Food ₹4,000 on a ₹30,000 salary is 4.0 days of work', () => {
    expect(daysOfWork(R(4_000), R(30_000))).toEqual({ tenths: 40 });
  });

  it('IN-2: ₹3,100 on ₹32,000 is 2.9 days', () => {
    expect(daysOfWork(R(3_100), R(32_000))).toEqual({ tenths: 29 });
  });

  it('IN-3: ₹12,000 against 10,000, 11,000 and 12,000 is +9.09% (909 bps)', () => {
    expect(vsUsual(R(12_000), [R(10_000), R(11_000), R(12_000)])).toEqual({
      changeBps: 909,
      cycles: 3,
    });
  });

  it('IN-4: with only 2 earlier cycles WS1 averages the 2 (D-14)', () => {
    // The spec shows nothing until 3 cycles (§20 D-14); WS1 returns the average of 2 and says so.
    expect(vsUsual(R(12_000), [R(10_000), R(11_000)])).toEqual({ changeBps: 1_429, cycles: 2 });
  });
});

describe('§17.13 money type selection (MT-1 … MT-4)', () => {
  // November 2026 (the 1st is a Sunday): 9 weekend days at ₹690 and 21 weekdays at ₹300, so the
  // weekend daily average is 2.3× the weekday one (Weekend Spender 2.3 ÷ 1.5 = 1.533). Food is
  // ₹4,260 of ₹12,510 (34%). WS1 reads Foodie at 40% (R11, PROPOSED), so Food at 34% doesn't
  // qualify here; the spec's 1.133 is Food at 34% against SH's 30% (§13.5). The outcomes of MT-1
  // and MT-2 are the same either way.
  const START = d('2026-11-01');
  const WEEKEND = new Set([0, 6, 7, 13, 14, 20, 21, 27, 28]);
  const FOOD = new Set([0, 6, 7, 13, 1, 2, 3, 4, 5]);
  const TRAVEL = new Set([14, 20, 21, 8, 9, 10, 11]); // ₹3,270 (26%), for MT-3
  const expenses = (travel26: boolean): CycleExpense[] => {
    const rest: CategoryId[] = travel26
      ? ['shopping', 'health', 'fun', 'family', 'other']
      : ['travel', 'shopping', 'health', 'fun', 'family', 'other'];
    let k = 0;
    return Array.from({ length: 30 }, (_, i) => ({
      amount: R(WEEKEND.has(i) ? 690 : 300),
      on: addDays(START, i),
      category: FOOD.has(i)
        ? 'food'
        : travel26 && TRAVEL.has(i)
          ? 'travel'
          : rest[k++ % rest.length]!,
    }));
  };
  const input = (over: Partial<MoneyTypeInput> = {}): MoneyTypeInput => ({
    cycle: { start: START, end: d('2026-11-30') },
    asOf: d('2026-11-30'),
    trackingSince: d('2026-08-01'),
    expenses: expenses(false),
    saving: { planned: null, deposited: R(0), depositDates: [] },
    health: null,
    previous: [],
    previousTypes: [],
    ...over,
  });
  // Spend ₹12,510 against a usual ₹15,835: 21% below (Comeback Kid 21 ÷ 15 = 1.40).
  const usual: PastCycle[] = ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) => ({
    start: d(s),
    expenses: [{ amount: R(15_835), on: d(s), category: 'other' }],
  }));

  it('the cycle reads as the vectors say: weekend 2.3×, Food 34%, Travel 26% (MT-3)', () => {
    const sum = (xs: CycleExpense[], c?: CategoryId) =>
      xs.filter((e) => !c || e.category === c).reduce((s, e) => s + e.amount, 0);
    expect(sum(expenses(false))).toBe(R(12_510));
    expect(sum(expenses(false), 'food')).toBe(R(4_260));
    expect(sum(expenses(true), 'travel')).toBe(R(3_270));
    const r = moneyType(input());
    expect(r.result).toMatchObject({ type: 'weekend_spender', proof: { ratioTenths: 23 } });
    expect(r.internal.strengths.weekend_spender).toBeCloseTo(1.533, 3);
    expect(r.internal.strengths.foodie).toBeUndefined();
  });

  it('MT-1: Comeback Kid 1.40 is within 10% of Weekend 1.533, so it wins; also Weekend Spender', () => {
    const r = moneyType(input({ previous: usual }));
    expect(r.internal.strengths.comeback_kid).toBeCloseTo(1.4, 6);
    expect(r.result).toMatchObject({
      type: 'comeback_kid',
      also: 'weekend_spender',
      proof: { changeBps: -2_100 },
    });
  });

  it('MT-2: Weekend won the last 2 cycles and nothing reaches 80% of it: kept, 3 in a row', () => {
    expect(
      moneyType(input({ previousTypes: ['weekend_spender', 'weekend_spender'] })).result,
    ).toMatchObject({ type: 'weekend_spender', inARow: 3 });
  });

  it('MT-3: as MT-2 with Traveller 1.30 (26%) second: Traveller takes over', () => {
    const r = moneyType(
      input({ expenses: expenses(true), previousTypes: ['weekend_spender', 'weekend_spender'] }),
    );
    expect(r.internal.strengths.traveller).toBeCloseTo(1.307, 3);
    expect(r.result).toMatchObject({ type: 'traveller', inARow: 1 });
  });

  it('MT-4: 9 expenses: locked', () => {
    expect(moneyType(input({ expenses: expenses(false).slice(0, 9) })).result).toEqual({
      status: 'locked',
    });
  });
});

describe('§17.13 report card (GR-2, GR-3)', () => {
  const NOV = { start: d('2026-11-01'), end: d('2026-11-30') };
  const past = (usual: Partial<Record<CategoryId, number>>): PastCycle[] =>
    ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) => ({
      start: d(s),
      expenses: Object.entries(usual).map(([c, rs]) => ({
        amount: R(rs),
        on: d(s),
        category: c as CategoryId,
      })),
    }));
  const card = (
    now: Partial<Record<CategoryId, number>>,
    usual: Partial<Record<CategoryId, number>>,
  ) => {
    const r = reportCard({
      cycle: NOV,
      asOf: NOV.end,
      expenses: Object.entries(now).map(([c, rs]) => ({
        amount: R(rs),
        on: NOV.start,
        category: c as CategoryId,
      })),
      previous: past(usual),
    });
    if (r.status !== 'ready') throw new Error('not ready');
    return r;
  };

  it('GR-2: against a ₹1,000 average: 1,050 A; 1,051 B; 1,150 B; 1,151 C; 1,300 C; 1,301 D', () => {
    const grade = (rs: number) => card({ food: rs }, { food: 1_000 }).categories[0]!.grade;
    expect([1_050, 1_051, 1_150, 1_151, 1_300, 1_301].map(grade)).toEqual([
      'A',
      'B',
      'B',
      'C',
      'C',
      'D',
    ]);
  });

  it('GR-3: Food 50% A, Shopping 30% C, Travel 20% B: 3.2 → B (PROPOSED bands); fix Shopping', () => {
    // Food ₹2,000 vs ₹2,000 (A); Shopping ₹1,200 vs ₹1,000 (+20%, C); Travel ₹800 vs ₹750 (+6.7%, B).
    const r = card(
      { food: 2_000, shopping: 1_200, travel: 800 },
      { food: 2_000, shopping: 1_000, travel: 750 },
    );
    expect(r.categories.map((c) => [c.category, c.grade])).toEqual([
      ['food', 'A'],
      ['travel', 'B'],
      ['shopping', 'C'],
    ]);
    const p = GRADE_CONFIG.points;
    expect(
      overallGrade([
        { points: p.A, weight: 50 },
        { points: p.C, weight: 30 },
        { points: p.B, weight: 20 },
      ]),
    ).toBe('B');
    expect(r).toMatchObject({ overall: 'B', fixOne: 'shopping' });
  });
});

// ---------------------------------------------------------------------------------------------
// §17.14 Parser

describe('§17.14 parser', () => {
  const item = (label: string, inr: number, category: CategoryId, dayOffset = 0) => ({
    label,
    amount: R(inr),
    category,
    dayOffset,
  });
  const parsed = (text: string) => parseEntries(text);

  it('P-1: "Aaj 240 ka lunch"', () => {
    expect(parsed('Aaj 240 ka lunch')).toEqual({
      items: [item('lunch', 240, 'food')],
      unparsed: [],
    });
  });

  it('P-2: "Lunch 250, auto 80"', () => {
    expect(parsed('Lunch 250, auto 80')).toEqual({
      items: [item('lunch', 250, 'food'), item('auto', 80, 'travel')],
      unparsed: [],
    });
  });

  it('P-3: "kal 500 petrol"', () => {
    expect(parsed('kal 500 petrol')).toEqual({
      items: [item('petrol', 500, 'travel', -1)],
      unparsed: [],
    });
  });

  it('P-4: "₹1,200 rent"', () => {
    expect(parsed('₹1,200 rent')).toEqual({ items: [item('rent', 1_200, 'rent')], unparsed: [] });
  });

  it('P-5: "Rs.99 recharge"', () => {
    expect(parsed('Rs.99 recharge')).toEqual({
      items: [item('recharge', 99, 'bills')],
      unparsed: [],
    });
  });

  it('P-6: "2.5k amazon"', () => {
    expect(parsed('2.5k amazon')).toEqual({
      items: [item('amazon', 2_500, 'shopping')],
      unparsed: [],
    });
  });

  it('P-7: "kal 500 petrol aur 200 khana"', () => {
    expect(parsed('kal 500 petrol aur 200 khana')).toEqual({
      items: [item('petrol', 500, 'travel', -1), item('khana', 200, 'food', -1)],
      unparsed: [],
    });
  });

  it('P-8: "parso 150 dawai"', () => {
    expect(parsed('parso 150 dawai')).toEqual({
      items: [item('dawai', 150, 'health', -2)],
      unparsed: [],
    });
  });

  it('P-9: "samosa 30 and vada pav 20"', () => {
    expect(parsed('samosa 30 and vada pav 20')).toEqual({
      items: [item('samosa', 30, 'other'), item('vada pav', 20, 'other')],
      unparsed: [],
    });
  });

  it('P-10: "dinner" / "lunch 0" / "car 20,00,000" are each unparsed', () => {
    for (const text of ['dinner', 'lunch 0', 'car 20,00,000'])
      expect(parsed(text)).toEqual({ items: [], unparsed: [text] });
  });

  it('P-11: "2 samosa 40": WS1 takes ₹2, flagged ambiguous (D-15)', () => {
    expect(parsed('2 samosa 40')).toEqual({
      items: [{ ...item('samosa 40', 2, 'other'), ambiguous: true }],
      unparsed: [],
    });
  });

  it('P-12: "Lunch 250,80 auto": WS1 reads one item of ₹25,080 (D-16)', () => {
    expect(parsed('Lunch 250,80 auto').items.map((i) => i.amount)).toEqual([R(25_080)]);
  });

  it('P-14: "zomato 450, kirana 600": Eating out ₹450, Food ₹600 (CL 61)', () => {
    expect(parsed('zomato 450, kirana 600')).toEqual({
      items: [item('zomato', 450, 'eating_out'), item('kirana', 600, 'food')],
      unparsed: [],
    });
  });

  it('P-16: Hindi multipliers: WS1 reads unparsed / ₹5 / unparsed (D-18)', () => {
    expect(parsed('dedh hazaar rent')).toEqual({ items: [], unparsed: ['dedh hazaar rent'] });
    expect(parsed('5 sau doodh').items.map((i) => i.amount)).toEqual([R(5)]);
    expect(parsed('dhai sau chai')).toEqual({ items: [], unparsed: ['dhai sau chai'] });
  });

  it('P-17: "+" and "&" don’t split: WS1 reads one ₹250 item, flagged ambiguous (D-18)', () => {
    for (const text of ['lunch 250 + auto 80', 'lunch 250 & auto 80']) {
      const r = parsed(text);
      expect(r.items).toHaveLength(1);
      expect(r.items[0]).toMatchObject({ amount: R(250), ambiguous: true });
    }
  });
});

describe('§17.14 categories (CAT-2)', () => {
  it('CAT-2: Food ₹600, Eating out ₹450, Rent ₹12,000 roll up by bucket', () => {
    expect(
      rollUp([
        { category: 'food', amount: R(600) },
        { category: 'eating_out', amount: R(450) },
        { category: 'rent', amount: R(12_000) },
      ]),
    ).toEqual({
      home_bills: R(12_000),
      daily_needs: R(600),
      family: R(0),
      loans_emis: R(0),
      lifestyle: R(450),
    });
  });
});

// ---------------------------------------------------------------------------------------------
// §17.15 EMI and formatting

describe('§17.15 EMI', () => {
  it.each([
    ['E-1', 20_000, 2_400, 6, 3_571, 21_426, 1_426],
    ['E-2', 30_00_000, 850, 240, 26_035, 62_48_400, 32_48_400],
    ['E-3', 50_000, 1_500, 12, 4_513, 54_156, 4_156],
    ['E-4', 12_000, 0, 12, 1_000, 12_000, 0],
    ['E-5', 5_00_000, 3_600, 24, 29_524, 7_08_576, 2_08_576],
    ['E-6', 1_00_000, 1_200, 3, 34_002, 1_02_006, 2_006],
  ] as const)('%s', (_id, principal, bps, months, e, total, interest) => {
    expect(emi({ principal: R(principal), annualRateBps: bps, months })).toEqual({
      emi: R(e),
      totalPayable: R(total),
      totalInterest: R(interest),
    });
  });
});

describe('§17.15 formatting', () => {
  const p = (inr: number): Paise => paise(Math.round(inr * 100));

  it('F-1: rounded rupees with Indian grouping', () => {
    expect([1_23_456.5, 0.49, 0.5, 1_00_00_000].map((x) => formatInr(p(x)))).toEqual([
      '₹1,23,457',
      '₹0',
      '₹1',
      '₹1,00,00,000',
    ]);
  });

  it('F-4: compact lakh and crore', () => {
    expect([1_23_457, 1_00_000, 2_50_00_000].map((x) => formatInrCompact(p(x)))).toEqual([
      '₹1.2L',
      '₹1L',
      '₹2.5Cr',
    ]);
  });

  it('F-5: below a lakh WS1 shows the full amount (D-2)', () => {
    expect([45_000, 12_34_567].map((x) => formatInrCompact(p(x)))).toEqual(['₹45,000', '₹12.3L']);
  });

  it('F-6: amounts in words', () => {
    expect([1_00_000, 1_20_500, 1].map((x) => amountToWords(p(x)))).toEqual([
      'one lakh rupees',
      'one lakh twenty thousand five hundred rupees',
      'one rupee',
    ]);
  });
});
