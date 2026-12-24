/**
 * Every boundary in engine-spec.md, tested just below, at and just above it, one paisa (or one day,
 * coin or entry) apart. Expected values are the spec's; its section is in each test's name. Edges with
 * their own tests elsewhere are not repeated: cash-flow bands and the Roll in assessment.test.ts,
 * score floors in identity.conformance.test.ts, overall-grade bands in grade.test.ts, the late-entry
 * window in tracker.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/allocation';
import { dayBand, moneyType, reportCard, type CycleExpense } from '../../src/analytics';
import { assess } from '../../src/assessment';
import { ageBand, benchmarkReference, classifySalary, salaryAnchors } from '../../src/benchmarks';
import type { CategoryId } from '../../src/categories';
import { addDays, localDate as d } from '../../src/dates';
import { emiShareOfSalaryPercent } from '../../src/emi';
import { goalRewardCheck, milestonesCrossed, rewardReversalDue } from '../../src/goals';
import {
  buyFreeze,
  closeDay,
  coinBalance,
  earn,
  expireDue,
  noSpendHero,
  spend,
  type CoinEntry,
} from '../../src/habits';
import { paise, rupees } from '../../src/money';
import { currentBalance, perDay, salaryCreditDue } from '../../src/tracker';
import { answers, type SimpleQuiz } from '../helpers';

const PAISA = 0.01; // in the rupees that `answers` takes

/** A High Roller with nothing capped (₹1,00,000 a month); each test moves one answer. */
const STRONG: Partial<SimpleQuiz> = {
  age: 30,
  salary: 1_00_000,
  home: 20_000,
  daily: 8_000,
  family: 0,
  emi: 0,
  life: 5_000,
  self: 'yes',
  fam: 'yes',
  term: 'yes',
  premium: 2_000,
  ef: 6_00_000,
  inv: 70_000,
};
const run = (q: Partial<SimpleQuiz> = {}) => assess(answers({ ...STRONG, ...q }));
const capsOf = (q: Partial<SimpleQuiz>) => run(q).internal.caps.map((c) => c.cap);
const stepsOf = (q: Partial<SimpleQuiz>) => run(q).result.steps.map((s) => s.key);

describe('§3 benchmarks', () => {
  it('§3.3 age bands: each starts on its first birthday and ends the day before the next band', () => {
    const starts = [18, 22, 25, 28, 31, 36, 41, 46, 51];
    for (const [i, start] of starts.entries()) {
      const end = i + 1 < starts.length ? starts[i + 1]! - 1 : 60;
      expect(ageBand(start)).toMatchObject({ ageMin: start, ageMax: end });
      expect(ageBand(end + 0.99)).toMatchObject({ ageMin: start, ageMax: end });
    }
    expect(ageBand(17.99)).toBeNull();
    expect(ageBand(61)).toBeNull();
  });

  it('§3.6 salary bands: A ≤ S is Affordable, C ≤ S Comfortable, S ≥ P Premium', () => {
    const [a, c, p] = salaryAnchors(25, 'Mumbai')!;
    const band = (s: number) => classifySalary(paise(s), [a, c, p]);
    expect([a - 1, a, a + 1].map(band)).toEqual(['below_affordable', 'affordable', 'affordable']);
    expect([c - 1, c, c + 1].map(band)).toEqual(['affordable', 'comfortable', 'comfortable']);
    expect([p - 1, p, p + 1].map(band)).toEqual(['comfortable', 'premium', 'premium']);
  });

  it('§3.7 rule 3: the reference is flagged as extrapolated only outside the anchors', () => {
    const flags = (s: number) =>
      benchmarkReference({ age: 25, city: 'Mumbai', salary: rupees(s) }).flags;
    expect(flags(45_000 - PAISA)).toEqual(['reference_extrapolated']);
    expect(flags(45_000)).toEqual([]);
    expect(flags(45_000 + PAISA)).toEqual([]);
    expect(flags(80_000 - PAISA)).toEqual([]);
    expect(flags(80_000)).toEqual([]);
    expect(flags(80_000 + PAISA)).toEqual(['reference_extrapolated']);
  });

  it('§3.7 rule 5: a salary of ₹0 is insufficient income; one paisa is not', () => {
    const flags = (s: number) =>
      benchmarkReference({ age: 25, city: 'Mumbai', salary: paise(s) }).flags;
    expect(flags(0)).toEqual(['insufficient_income']);
    expect(flags(1)).toEqual(['reference_extrapolated']);
  });
});

describe('§4 allocation (S ₹60,000)', () => {
  const S = rupees(60_000);
  const plan = (x: { M?: number; E?: number; R?: number }) =>
    allocate({
      salary: S,
      mandatory: paise(x.M ?? 30_000_00),
      emergencyOpening: paise(x.E ?? 0),
      rollOpening: paise(x.R ?? 0),
    });

  it('§4.2 complete and rollRate: from E = 6 × S', () => {
    const at = (e: number) => {
      const { emergencyComplete, emergency, roll } = plan({ E: e });
      return { emergencyComplete, emergency, roll };
    };
    const target = S * 6;
    const after = { emergencyComplete: true, emergency: 0, roll: rupees(6_000) };
    expect(at(target - 1)).toEqual({ emergencyComplete: false, emergency: 1, roll: rupees(3_000) });
    expect(at(target)).toEqual(after);
    expect(at(target + 1)).toEqual(after);
  });

  it('§4.3 near the target only the gap is contributed: from a gap of 15% of S', () => {
    const full = rupees(9_000);
    const emergency = (gap: number) => plan({ E: S * 6 - gap }).emergency;
    expect([full - 1, full, full + 1].map(emergency)).toEqual([full - 1, full, full]);
  });

  it('§4.3 the Roll stops at its cap of 1 × S', () => {
    const roll = (r: number) => plan({ R: r }).roll;
    expect([S - 1, S, S + 1].map(roll)).toEqual([1, 0, 0]);
    const gap = rupees(3_000); // 5% of S
    expect([gap - 1, gap, gap + 1].map((g) => roll(S - g))).toEqual([gap - 1, gap, gap]);
  });

  it('§4.3 M against S: a surplus of one paisa goes to emergency; one paisa over is a deficit', () => {
    const at = (m: number) => {
      const { emergency, lifestyle, roll, investment, deficit } = plan({ M: m });
      return { emergency, lifestyle, roll, investment, deficit };
    };
    const none = { emergency: 0, lifestyle: 0, roll: 0, investment: 0, deficit: 0 };
    expect(at(S - 1)).toEqual({ ...none, emergency: 1 });
    expect(at(S)).toEqual(none);
    expect(at(S + 1)).toEqual({ ...none, deficit: 1 });
  });
});

describe('§7.2 score components (internal)', () => {
  const part = (
    q: Partial<SimpleQuiz>,
    key: 'cashflow' | 'emergency' | 'investments' | 'lifestyle',
  ) => run(q).internal.components[key];

  it('cash flow: a deficit only when M > S', () => {
    const status = (home: number) => part({ home }, 'cashflow').status;
    expect(status(90_000 - PAISA)).toBe('ok'); // + 8,000 + 2,000 = S − 1 paisa
    expect(status(90_000)).toBe('ok');
    expect(status(90_000 + PAISA)).toBe('deficit');
  });

  it('emergency: full only from E = 6 × S, and never more', () => {
    const points = (ef: number) => part({ ef }, 'emergency').points;
    expect(points(6_00_000 - PAISA)).toBeLessThan(25);
    expect(points(6_00_000)).toBe(25);
    expect(points(6_00_000 + PAISA)).toBe(25);
  });

  it('investments: unassessable at a capacity of ₹0, assessed from one paisa', () => {
    // Fund complete: 10% lifestyle and 10% Roll come first, so capacity is 80,000 − M.
    const at = (home: number) => {
      const r = run({ home, inv: 0, life: 0 });
      return [r.result.plan.investment, r.internal.components.investments.status];
    };
    expect(at(70_000 - PAISA)).toEqual([1, 'ok']);
    expect(at(70_000)).toEqual([0, 'unassessable']);
    expect(at(70_000 + PAISA)).toEqual([0, 'unassessable']);
  });

  it('investments: full from I = the plan’s capacity', () => {
    expect(run().result.plan.investment).toBe(rupees(50_000));
    const points = (inv: number) => part({ inv }, 'investments').points;
    expect(points(50_000 - PAISA)).toBeLessThan(15);
    expect(points(50_000)).toBe(15);
    expect(points(50_000 + PAISA)).toBe(15);
  });

  it('lifestyle: within budget up to the plan amount, then through the Roll', () => {
    expect(run().result.plan.lifestyle).toBe(rupees(10_000));
    const points = (life: number) => part({ life }, 'lifestyle').points;
    expect([10_000 - PAISA, 10_000, 10_000 + PAISA].map(points)).toEqual([5, 5, 3]);
    // The Roll contribution is ₹10,000 (fund complete).
    expect([20_000 - PAISA, 20_000, 20_000 + PAISA].map(points)).toEqual([3, 3, 1]);
  });

  it('lifestyle: nothing once total spend passes S', () => {
    const points = (life: number) => part({ life }, 'lifestyle').points;
    expect([70_000 - PAISA, 70_000, 70_000 + PAISA].map(points)).toEqual([1, 1, 0]); // M is 30,000
  });
});

describe('§8.2 identity caps, to the paisa', () => {
  it.each([
    ['ef1', 1_00_000, 'grinder', 'strategist'],
    ['ef3', 3_00_000, 'strategist', 'money_master'],
    ['ef6', 6_00_000, 'money_master', 'high_roller'],
  ] as const)(
    '%s: E below ₹%d caps the identity; at it and above it does not',
    (cap, edge, under, over) => {
      expect(capsOf({ ef: edge - PAISA })).toContain(cap);
      expect(capsOf({ ef: edge })).not.toContain(cap);
      expect(capsOf({ ef: edge + PAISA })).not.toContain(cap);
      expect(run({ ef: edge - PAISA }).result.identity).toBe(under);
      expect(run({ ef: edge }).result.identity).toBe(over);
      expect(run({ ef: edge + PAISA }).result.identity).toBe(over);
    },
  );

  it('basic_living: only when home + daily + family > S', () => {
    const basic = (home: number) => capsOf({ home, life: 0, premium: 0 }).includes('basic_living');
    expect([92_000 - PAISA, 92_000, 92_000 + PAISA].map(basic)).toEqual([false, false, true]);
  });

  it('overspend: only when M + lifestyle > S', () => {
    const over = (life: number) => capsOf({ life }).includes('overspend');
    expect([70_000 - PAISA, 70_000, 70_000 + PAISA].map(over)).toEqual([false, false, true]);
  });

  it('no_income: at ₹0 only', () => {
    expect(capsOf({ salary: 0 })).toContain('no_income');
    expect(capsOf({ salary: PAISA })).not.toContain('no_income');
  });
});

describe('§9.2 next steps', () => {
  it('deficit: spend > S, with the gap as its amount', () => {
    expect(stepsOf({ life: 70_000 })).not.toContain('deficit');
    expect(run({ life: 70_000 + PAISA }).result.steps[0]).toMatchObject({
      key: 'deficit',
      amount: 1,
    });
  });

  it('essentials: M > the Mumbai reference and M ≤ S', () => {
    // Age 30, ₹1,00,000: the reference is ₹49,825 (vector B-5); 8,000 + 2,000 are fixed here.
    const fires = (home: number) => stepsOf({ home }).includes('essentials');
    expect([39_825 - PAISA, 39_825, 39_825 + PAISA].map(fires)).toEqual([false, false, true]);
    expect(fires(90_000)).toBe(true); // M = S
    expect(fires(90_000 + PAISA)).toBe(false); // a deficit instead
  });

  it('emergency: E < 6 × S', () => {
    const fires = (ef: number) => stepsOf({ ef }).includes('emergency');
    expect([6_00_000 - PAISA, 6_00_000, 6_00_000 + PAISA].map(fires)).toEqual([true, false, false]);
  });

  it('investments: I < plan.investment', () => {
    const fires = (inv: number) => stepsOf({ inv }).includes('investments');
    expect([50_000 - PAISA, 50_000, 50_000 + PAISA].map(fires)).toEqual([true, false, false]);
  });

  it('lifestyle: above plan.lifestyle while spend ≤ S', () => {
    const fires = (life: number) => stepsOf({ life }).includes('lifestyle');
    expect([10_000 - PAISA, 10_000, 10_000 + PAISA].map(fires)).toEqual([false, false, true]);
    expect([70_000, 70_000 + PAISA].map(fires)).toEqual([true, false]);
  });
});

describe('§10.2 bridge obstacle', () => {
  /** Below The High Roller (family cover unanswered never triggers a scene). */
  const obstacle = (q: Partial<SimpleQuiz>) => run({ fam: 'unknown', ...q }).result.bridge.obstacle;

  it('debt: EMIs above 30% of S; exactly 30% doesn’t', () => {
    const at = (emi: number) => obstacle({ emi, home: 5_000, inv: 1_00_000 });
    expect([30_000 - PAISA, 30_000, 30_000 + PAISA].map(at)).toEqual([
      'unplanned',
      'unplanned',
      'debt',
    ]);
  });

  it('emergency, investing and lifestyle: against the plan, to the paisa', () => {
    expect([6_00_000 - PAISA, 6_00_000].map((ef) => obstacle({ ef }))).toEqual([
      'emergency',
      'unplanned',
    ]);
    expect([50_000 - PAISA, 50_000].map((inv) => obstacle({ inv }))).toEqual([
      'investing',
      'unplanned',
    ]);
    expect([10_000, 10_000 + PAISA].map((life) => obstacle({ life }))).toEqual([
      'unplanned',
      'lifestyle',
    ]);
  });

  it('deficit: spend > S comes first', () => {
    expect([70_000, 70_000 + PAISA].map((life) => obstacle({ life }))).toEqual([
      'lifestyle',
      'deficit',
    ]);
  });
});

describe('§11 tracker', () => {
  it('§11.3 rule 2: the salary credit looks at the 5 days before salary day', () => {
    const salaryDay = d('2026-12-01');
    const due = (daysBefore: number) =>
      salaryCreditDue(salaryDay, [addDays(salaryDay, -daysBefore)]);
    expect([6, 5, 4, 1, 0].map(due)).toEqual([false, true, true, true, false]);
  });

  it('§11.4: outdated from 8 days with no entries', () => {
    const outdated = (age: number) =>
      currentBalance({
        balance: { amount: rupees(20_000), setOn: d('2026-12-02'), setAt: 0 },
        salary: rupees(50_000),
        salaryDay: 1,
        today: addDays(d('2026-12-02'), age),
        entries: [],
      }).outdated;
    expect([7, 8, 9].map(outdated)).toEqual([false, true, true]);
  });

  it('§11.5 rule 3: ₹ a day is floored to the paisa and never below ₹0', () => {
    const at = (left: number) => {
      const r = perDay(paise(left), d('2026-12-02'), 1); // 30 days to salary
      return [r.perDay, r.updateBalance];
    };
    expect(at(-1)).toEqual([0, true]);
    expect(at(0)).toEqual([0, false]);
    expect([29, 30, 59, 60].map((left) => at(left)[0])).toEqual([0, 1, 1, 2]);
  });
});

describe('§12 goals, streaks and coins', () => {
  it('§12.1 milestones: crossed on reaching the share, once', () => {
    const target = rupees(10_000);
    for (const p of [25, 50, 75, 100]) {
      const edge = (target * p) / 100;
      const before = paise(edge - 2);
      expect(milestonesCrossed(before, paise(edge - 1), target)).toEqual([]);
      expect(milestonesCrossed(before, paise(edge), target)).toEqual([p]);
      expect(milestonesCrossed(before, paise(edge + 1), target)).toEqual([p]);
      expect(milestonesCrossed(paise(edge), paise(edge + 1), target)).toEqual([]);
    }
  });

  it('§12.1 goal reward: age 30 days, target ₹2,000, 4 deposit days, balance 7 days old', () => {
    const today = d('2026-12-31');
    const days = (n: number) => Array.from({ length: n }, (_, i) => addDays(today, -i));
    const failed = (x: {
      age?: number;
      target?: number;
      deposits?: number;
      balanceAge?: number;
    }) => {
      const target = paise(x.target ?? 2_000_00);
      return goalRewardCheck({
        goalCreatedOn: addDays(today, -(x.age ?? 30)),
        target,
        depositDates: days(x.deposits ?? 4),
        balance: { amount: target, setOn: addDays(today, -(x.balanceAge ?? 7)) },
        today,
      }).failed;
    };
    expect([29, 30, 31].map((age) => failed({ age }))).toEqual([['goal_too_new'], [], []]);
    expect([1_999_99, 2_000_00, 2_000_01].map((target) => failed({ target }))).toEqual([
      ['target_too_small'],
      [],
      [],
    ]);
    expect([3, 4, 5].map((deposits) => failed({ deposits }))).toEqual([
      ['too_few_deposits'],
      [],
      [],
    ]);
    expect([6, 7, 8].map((balanceAge) => failed({ balanceAge }))).toEqual([
      [],
      [],
      ['balance_not_recent'],
    ]);
  });

  it('§12.1 reward reversal: within 30 days', () => {
    const on = d('2026-12-06');
    expect([29, 30, 31].map((n) => rewardReversalDue(on, addDays(on, n)))).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('§12.2 rule 4: a freeze costs 50 coins; at most 2 are held', () => {
    const buy = (held: number, coins: number) => {
      const r = buyFreeze({ current: 3, best: 3, freezesHeld: held }, coins);
      return r.ok ? r.state.freezesHeld : r.reason;
    };
    expect([49, 50, 51].map((c) => buy(0, c))).toEqual(['insufficient_coins', 1, 1]);
    expect([0, 1, 2].map((h) => buy(h, 500))).toEqual([1, 2, 'max_held']);
  });

  it('§12.2 rule 5: the weekly reward is due on every 7th streak day', () => {
    const due = (day: number) =>
      closeDay({ current: day - 1, best: day - 1, freezesHeld: 0 }, true).weekCompleted;
    expect([6, 7, 8, 13, 14, 15].map(due)).toEqual([false, true, false, false, true, false]);
  });

  it('§12.3 rule 5: No-Spend Hero at 8 different days in the cycle', () => {
    const cycle = { start: d('2026-12-01'), end: d('2026-12-31') };
    const hero = (n: number) =>
      noSpendHero(
        Array.from({ length: n }, (_, i) => addDays(cycle.start, i)),
        cycle,
      );
    expect([7, 8, 9].map(hero)).toEqual([false, true, true]);
    const seven = Array.from({ length: 7 }, (_, i) => addDays(cycle.start, i));
    expect(noSpendHero([...seven, addDays(cycle.start, -1)], cycle)).toBe(false);
    expect(noSpendHero([...seven, addDays(cycle.end, 1)], cycle)).toBe(false);
    expect(noSpendHero([...seven, cycle.end], cycle)).toBe(true);
  });

  it('§12.4: monthly limits stop after 8 no-spend days and 5 referrals', () => {
    const granted = (reason: 'no_spend_day' | 'referral', n: number) => {
      const ledger: CoinEntry[] = [];
      return Array.from({ length: n }, (_, i) => {
        const r = earn(ledger, {
          reason,
          on: addDays(d('2026-12-01'), i),
          id: `e${i}`,
          ref: `r${i}`,
        });
        if (r.entry) ledger.push(r.entry);
        return r.coins > 0;
      });
    };
    expect(granted('no_spend_day', 9)).toEqual([...Array(8).fill(true), false]);
    expect(granted('referral', 6)).toEqual([...Array(5).fill(true), false]);
  });

  const lot = (amount: number): CoinEntry => ({
    id: 'a',
    type: 'earn',
    reason: 'balance_fresh',
    amount,
    on: d('2026-12-06'),
    expiresOn: d('2027-12-06'),
    ref: 'x',
  });

  it('§12.4 rule 1: habit coins stop at 200 a day', () => {
    const grant = (already: number) => {
      const r = earn([lot(already)], {
        reason: 'weekly_checkin',
        on: d('2026-12-06'),
        id: 'b',
        ref: 'w',
      });
      return [r.coins, r.limit];
    };
    expect(grant(189)).toEqual([10, undefined]);
    expect(grant(190)).toEqual([10, undefined]);
    expect(grant(191)).toEqual([9, 'daily_cap']);
    expect(grant(200)).toEqual([0, 'daily_cap']);
  });

  it('§12.4 rules 3–4: coins can be spent until the day before they expire', () => {
    const at = (day: string) => {
      const ledger = [lot(50)];
      return {
        spent: spend(ledger, { reason: 'streak_freeze', amount: 50, on: d(day), id: 's' }).ok,
        coinsLeft: 50 + coinBalance(expireDue(ledger, d(day), (id) => `x${id}`)),
      };
    };
    expect(at('2027-12-05')).toEqual({ spent: true, coinsLeft: 50 });
    expect(at('2027-12-06')).toEqual({ spent: false, coinsLeft: 0 });
    expect(at('2027-12-07')).toEqual({ spent: false, coinsLeft: 0 });
  });
});

describe('§13 insights', () => {
  const START = d('2026-11-01'); // a Sunday
  const END = d('2026-11-30');
  const spendOn = (
    day: number,
    amount: number,
    category: CategoryId,
    more: Partial<CycleExpense> = {},
  ): CycleExpense => ({ amount: paise(amount), on: addDays(START, day), category, ...more });

  it('§13.4 with no daily plan: medium from ₹300, dark from ₹800, to the paisa', () => {
    const band = (p: number) => dayBand([{ amount: paise(p), category: 'food' }], null);
    expect([299_99, 300_00, 300_01].map(band)).toEqual(['light', 'medium', 'medium']);
    expect([799_99, 800_00, 800_01].map(band)).toEqual(['medium', 'dark', 'dark']);
    expect(band(1)).toBe('light');
  });

  it('§13.6 rule 1: grade bounds are inclusive at the top, to the paisa', () => {
    const previous = ['2026-08-01', '2026-09-01', '2026-10-01'].map((start) => ({
      start: d(start),
      expenses: [{ amount: rupees(1_000), on: d(start), category: 'food' as const }],
    }));
    const grade = (p: number) => {
      const r = reportCard({
        cycle: { start: START, end: END },
        asOf: END,
        expenses: [spendOn(0, p, 'food')],
        previous,
      });
      return r.status === 'ready' ? r.categories[0]!.grade : r.status;
    };
    expect([1_049_99, 1_050_00, 1_050_01].map(grade)).toEqual(['A', 'A', 'B']);
    expect([1_149_99, 1_150_00, 1_150_01].map(grade)).toEqual(['B', 'B', 'C']);
    expect([1_299_99, 1_300_00, 1_300_01].map(grade)).toEqual(['C', 'C', 'D']);
  });

  // The money type through its public result: which types show, never a strength.
  const typesOf = (expenses: CycleExpense[], more: { asOf?: string; previous?: number } = {}) => {
    const { internal, result } = moneyType({
      cycle: { start: START, end: END },
      asOf: d(more.asOf ?? END),
      trackingSince: START,
      expenses,
      saving: { planned: null, deposited: paise(0), depositDates: [] },
      health: null,
      previous:
        more.previous === undefined
          ? []
          : ['2026-08-01', '2026-09-01', '2026-10-01'].map((start) => ({
              start: d(start),
              expenses: [
                { amount: paise(more.previous!), on: d(start), category: 'food' as const },
              ],
            })),
      previousTypes: [],
    });
    return result.status === 'locked' ? null : Object.keys(internal.strengths);
  };
  /** ₹1,000 a day in Health on every day of the cycle: 30 expenses, ₹30,000. */
  const flat = Array.from({ length: 30 }, (_, i) => spendOn(i, 1_000_00, 'health'));

  it('§13.5 step 1: unlocks at 10 expenses and 15 days', () => {
    const unlocked = (n: number, asOf: string) => typesOf(flat.slice(0, n), { asOf }) !== null;
    expect([9, 10, 11].map((n) => unlocked(n, '2026-11-30'))).toEqual([false, true, true]);
    expect(['2026-11-14', '2026-11-15', '2026-11-16'].map((day) => unlocked(12, day))).toEqual([
      false,
      true,
      true,
    ]);
  });

  /** ₹75,000 of Health over the cycle plus one share: exactly `share` of the total at `p`. */
  const withShare = (category: CategoryId, rest: number, p: number) => [
    ...Array.from({ length: 30 }, (_, i) => spendOn(i, rest / 30, 'health')),
    ...Array.from({ length: 10 }, (_, i) => spendOn(i, i === 0 ? p - 9 * 100 : 100, category)),
  ];

  it('§13.5 Shopaholic from 25% of spend; Traveller from 20%', () => {
    const shop = (p: number) =>
      typesOf(withShare('shopping', 75_000_00, p))!.includes('shopaholic');
    expect([25_000_00 - 1, 25_000_00, 25_000_00 + 1].map(shop)).toEqual([false, true, true]);
    const travel = (p: number) => typesOf(withShare('travel', 75_000_00, p))!.includes('traveller');
    expect([18_750_00 - 1, 18_750_00, 18_750_00 + 1].map(travel)).toEqual([false, true, true]);
  });

  it('§13.5 Auto-Pay Fan: 4 subscriptions, or 8% of spend', () => {
    const count = (n: number) =>
      typesOf([
        ...flat,
        ...Array.from({ length: n }, (_, i) => spendOn(i, 100, 'bills', { subscription: true })),
      ])!.includes('auto_pay_fan');
    expect([3, 4, 5].map(count)).toEqual([false, true, true]);
    const share = (p: number) =>
      typesOf([
        ...Array.from({ length: 20 }, (_, i) => spendOn(i, 4_600_00, 'health')),
        spendOn(3, p, 'bills', { subscription: true }),
      ])!.includes('auto_pay_fan');
    expect([8_000_00 - 1, 8_000_00, 8_000_00 + 1].map(share)).toEqual([false, true, true]);
  });

  it('§13.5 Little-by-Little: 40 expenses under ₹200', () => {
    const fires = (n: number, p: number) =>
      typesOf(Array.from({ length: n }, (_, i) => spendOn(i % 30, p, 'health')))!.includes(
        'little_by_little',
      );
    expect([39, 40, 41].map((n) => fires(n, 199_99))).toEqual([false, true, true]);
    expect([199_99, 200_00, 200_01].map((p) => fires(40, p))).toEqual([true, false, false]);
  });

  it('§13.5 Night Owl: from 30% of expenses at 10 pm or later', () => {
    const fires = (late: number) =>
      typesOf(
        Array.from({ length: 20 }, (_, i) =>
          spendOn(i, 1_000_00, 'health', { hour: i < late ? 22 : 21 }),
        ),
      )!.includes('night_owl');
    expect([5, 6, 7].map(fires)).toEqual([false, true, true]);
  });

  it('§13.5 Weekend Spender: from 1.5 × the weekday average', () => {
    const fires = (weekend: number) =>
      typesOf(
        flat.map((e, i) => (i % 7 === 0 || i % 7 === 6 ? { ...e, amount: paise(weekend) } : e)),
      )!.includes('weekend_spender');
    expect([1_499_99, 1_500_00, 1_500_01].map(fires)).toEqual([false, true, true]);
  });

  it('§13.5 Payday Splurger: from 40% of Lifestyle spend in the first 5 days', () => {
    const fires = (early: number, day = 4) =>
      typesOf([
        ...flat,
        spendOn(day, early, 'shopping'),
        spendOn(20, 6_000_00, 'shopping'),
      ])!.includes('payday_splurger');
    expect([4_000_00 - 1, 4_000_00, 4_000_00 + 1].map((p) => fires(p))).toEqual([
      false,
      true,
      true,
    ]);
    expect(fires(4_000_00, 5)).toBe(false); // the 6th day
  });

  it('§13.5 Early Spender: last 7 days at most 40% of the first 7', () => {
    const fires = (last: number) =>
      typesOf([
        ...flat.slice(0, 23), // ₹7,000 in the first 7 days, nothing yet in the last 7
        spendOn(29, last, 'health'),
      ])!.includes('early_spender');
    expect([2_800_00 - 1, 2_800_00, 2_800_00 + 1].map(fires)).toEqual([true, true, false]);
  });

  it('§13.5 Comeback Kid: from 15% below the usual', () => {
    // This cycle is ₹30,000; "usual" is each of the 3 cycles before. 15% below ₹x is ₹30,000.
    const usual = (pct: number) => Math.round(30_000_00 / (1 - pct / 100));
    const fires = (pct: number) =>
      typesOf(flat, { previous: usual(pct) })!.includes('comeback_kid');
    expect([14.9, 15, 15.1].map(fires)).toEqual([false, true, true]);
  });
});

describe('§16.1 EMI share of salary', () => {
  it('rounds half-up to a whole percent', () => {
    const share = (p: number) => emiShareOfSalaryPercent(paise(p), rupees(1_00_000));
    expect([10_499_99, 10_500_00, 10_500_01].map(share)).toEqual([10, 11, 11]);
  });
});
