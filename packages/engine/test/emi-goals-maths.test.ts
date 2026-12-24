/**
 * EMI, goal and emergency-fund maths against worked examples (engine-spec §4.2, §8.6, §12.1, §16.1;
 * PRD §6.1), with the rounding checked one paisa either side. The spec's own E-, G- and M- vectors
 * are in golden/; these are worked by hand or by exact fractions, not by the engine.
 */
import { describe, expect, it } from 'vitest';
import { allocate } from '../src/allocation';
import { assess } from '../src/assessment';
import { localDate as d } from '../src/dates';
import { emi, EMI_LOAN_TYPES } from '../src/emi';
import { dailyTarget, monthlyTarget, monthsLeft } from '../src/goals';
import { paise, rupees } from '../src/money';
import { answers } from './helpers';

describe('EMI (§16.1)', () => {
  it('by hand: ₹10,000 at 12% for 2 months is ₹5,075', () => {
    // r = 1% a month: 10,000 × 0.01 × 1.0201 ÷ 0.0201 = 5,075.12 → 5,075; × 2 = 10,150.
    expect(emi({ principal: rupees(10_000), annualRateBps: 1_200, months: 2 })).toEqual({
      emi: rupees(5_075),
      totalPayable: rupees(10_150),
      totalInterest: rupees(150),
    });
  });

  it('by hand: one month at 12% is the amount plus 1%', () => {
    expect(emi({ principal: rupees(10_000), annualRateBps: 1_200, months: 1 })).toEqual({
      emi: rupees(10_100),
      totalPayable: rupees(10_100),
      totalInterest: rupees(100),
    });
  });

  it('rounds to the nearest rupee: 49 paise down, 50 paise up', () => {
    // No interest over 2 months, so the exact EMI is half the amount.
    const half = (p: number) => emi({ principal: paise(p), annualRateBps: 0, months: 2 }).emi;
    expect(half(2_000_98)).toBe(rupees(1_000)); // ₹1,000.49
    expect(half(2_001_00)).toBe(rupees(1_001)); // ₹1,000.50
    expect(half(2_001_02)).toBe(rupees(1_001)); // ₹1,000.51
  });

  /** The §16.1 formula in exact fractions, to the nearest rupee (half up), in paise. */
  function exactEmi(principal: number, bps: number, months: number): number {
    const one = 120_000n; // 1 + r = (120,000 + bps) ÷ 120,000
    const grow = (one + BigInt(bps)) ** BigInt(months);
    const num = BigInt(principal) * BigInt(bps) * grow;
    const den = one * (grow - one ** BigInt(months));
    return Number((2n * num + 100n * den) / (200n * den)) * 100;
  }

  it.each(Object.entries(EMI_LOAN_TYPES))(
    '%s loans: every preset edge matches the formula in exact fractions, to the rupee',
    (_type, t) => {
      const mid = paise(Math.round((t.minAmount + t.maxAmount) / 2) + 37); // odd paise
      for (const principal of [t.minAmount, t.defaultAmount, mid, t.maxAmount])
        for (const months of [
          t.minTenureMonths,
          t.defaultTenureMonths,
          t.maxTenureMonths,
          ...(t.tenureMonthsOptions ?? []),
        ])
          for (let bps = t.minRateBps; bps <= t.maxRateBps; bps += 25) {
            const r = emi({ principal, annualRateBps: bps, months });
            const label = `${principal} paise at ${bps} bps for ${months} months`;
            expect(r.emi, label).toBe(exactEmi(principal, bps, months));
            expect(r.totalPayable, label).toBe(r.emi * months);
            expect(r.totalInterest, label).toBe(r.totalPayable - principal);
            expect(r.totalInterest, label).toBeGreaterThan(0);
          }
    },
  );
});

describe('goal timelines (§12.1)', () => {
  const target = (t: number, saved: number, by: string) =>
    monthlyTarget({ target: paise(t), saved: paise(saved), today: d('2026-12-06'), by: d(by) });

  it('save every month: rounded up to the rupee, from the first extra paisa', () => {
    const by = '2027-03-06'; // 3 months
    expect(target(9_000_00 - 1, 0, by)).toBe(rupees(3_000));
    expect(target(9_000_00, 0, by)).toBe(rupees(3_000));
    expect(target(9_000_00 + 1, 0, by)).toBe(rupees(3_001));
    expect(target(9_000_00, 1, by)).toBe(rupees(3_000)); // one paisa already saved
  });

  it('one paisa short still asks for a rupee; reached or passed asks for nothing', () => {
    const by = '2027-06-06';
    expect(target(2_000_00, 2_000_00 - 1, by)).toBe(rupees(1));
    expect(target(2_000_00, 2_000_00, by)).toBe(0);
    expect(target(2_000_00, 2_000_00 + 1, by)).toBe(0);
  });

  it('a day: monthly ÷ 30, half-up to the rupee', () => {
    // 14 ÷ 30 = 0.47, 15 ÷ 30 = 0.50, 44 ÷ 30 = 1.47, 45 ÷ 30 = 1.50
    expect([14, 15, 44, 45].map((r) => dailyTarget(rupees(r)))).toEqual(
      [0, 1, 1, 2].map((r) => rupees(r)),
    );
  });

  it('the default goals: ₹15,000 in 3, 6 or 12 months', () => {
    const plan = (by: string) => {
      const m = target(15_000_00, 0, by);
      return [m / 100, dailyTarget(m) / 100];
    };
    expect(plan('2027-03-06')).toEqual([5_000, 167]); // 166.67
    expect(plan('2027-06-06')).toEqual([2_500, 83]); // 83.33
    expect(plan('2027-12-06')).toEqual([1_250, 42]); // 41.67
  });

  it('months left across month ends: a part month counts as one', () => {
    const left = (from: string, by: string) => monthsLeft(d(from), d(by));
    expect(left('2027-01-31', '2027-02-28')).toBe(1);
    expect(left('2027-01-31', '2027-03-01')).toBe(2);
    expect(left('2028-01-31', '2028-02-29')).toBe(1);
    expect(left('2027-02-28', '2027-03-28')).toBe(1);
    expect(left('2027-02-28', '2027-03-29')).toBe(2);
    expect(left('2026-12-31', '2027-01-01')).toBe(1);
    expect(left('2026-12-31', '2027-12-31')).toBe(12);
  });
});

describe('emergency fund (§4.2, §8.6)', () => {
  const plan = (salary: number, saved = 0) =>
    allocate({
      salary: paise(salary),
      mandatory: paise(0),
      emergencyOpening: paise(saved),
      rollOpening: paise(0),
    });

  it('the target is exactly 6 months of salary, never rounded', () => {
    expect(plan(50_000_00).emergencyTarget).toBe(rupees(3_00_000)); // PRD §6.1
    expect(plan(43_217_89).emergencyTarget).toBe(2_59_307_34); // 43,217.89 × 6
    expect(plan(1).emergencyTarget).toBe(6);
  });

  it('15% a month, half-up to the paisa', () => {
    expect(plan(50_000_00).emergency).toBe(rupees(7_500));
    expect(plan(1_000_03).emergency).toBe(150_00); // 150.0045
    expect(plan(1_000_10).emergency).toBe(150_02); // 150.0150
    expect(plan(1_000_09).emergency).toBe(150_01); // 150.0135
  });

  /** Salary ₹50,000 with room for the full ₹7,500 a month; ₹50,000 is one month's fund. */
  const eta = (saved: number) => {
    const { next } = assess(answers({ ef: saved })).result;
    const step = next.actions.find((a) => a.cap === 'ef1')!;
    return { amount: step.amount, monthly: step.monthly, months: step.etaMonths };
  };

  it('about how many months: what is left ÷ the monthly amount, rounded up', () => {
    const at = (months: number) => ({ amount: rupees(50_000), monthly: rupees(7_500), months });
    expect(eta(0)).toEqual(at(7)); // 6.67
    expect(eta(5_000)).toEqual(at(6)); // exactly 6 × 7,500 left
    expect(eta(4_999.99)).toEqual(at(7)); // one paisa more
    expect(eta(5_000.01)).toEqual(at(6));
    expect(eta(42_500)).toEqual(at(1));
    expect(eta(49_999.99)).toEqual(at(1));
  });

  it('no timeline when the plan has nothing to set aside', () => {
    const { next, plan: p } = assess(
      answers({ home: 50_000, daily: 0, family: 0, life: 0 }),
    ).result;
    expect(p.emergency).toBe(0);
    expect(next.actions.find((a) => a.cap === 'ef1')).toMatchObject({ etaMonths: null });
  });
});
