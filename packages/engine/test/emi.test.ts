import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { EMI_LOAN_TYPES, emi, emiShareOfSalaryPercent } from '../src/emi';
import { paise, rupees } from '../src/money';

describe('EMI calculator (SH §9)', () => {
  // SH §9 check value: ₹20,000, 24%, 6 months → EMI ₹3,571, interest ₹1,426, total ₹21,426.
  it('matches the BRD check value', () => {
    expect(emi({ principal: rupees(20_000), annualRateBps: 2_400, months: 6 })).toEqual({
      emi: rupees(3_571),
      totalPayable: rupees(21_426),
      totalInterest: rupees(1_426),
    });
  });

  it('uses P ÷ n when the rate is zero', () => {
    expect(emi({ principal: rupees(12_000), annualRateBps: 0, months: 12 })).toEqual({
      emi: rupees(1_000),
      totalPayable: rupees(12_000),
      totalInterest: rupees(0),
    });
  });

  it('rounds the EMI to the nearest rupee', () => {
    const r = emi({ principal: rupees(30_00_000), annualRateBps: 850, months: 240 });
    expect(r.emi % 100).toBe(0);
    expect(r.emi).toBe(rupees(26_035)); // 30L, 8.5%, 20 years
  });

  it('rejects invalid inputs', () => {
    expect(() => emi({ principal: rupees(-1), annualRateBps: 100, months: 6 })).toThrow(RangeError);
    expect(() => emi({ principal: rupees(1), annualRateBps: -1, months: 6 })).toThrow(RangeError);
    expect(() => emi({ principal: rupees(1), annualRateBps: 100, months: 0 })).toThrow(RangeError);
    expect(() => emi({ principal: rupees(1), annualRateBps: 100, months: 1.5 })).toThrow(
      RangeError,
    );
  });

  it('never returns negative interest, and total = EMI × months', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_00_00_000 }),
        fc.integer({ min: 0, max: 4_200 }),
        fc.integer({ min: 1, max: 360 }),
        (p, bps, n) => {
          const r = emi({ principal: rupees(p), annualRateBps: bps, months: n });
          expect(r.totalPayable).toBe(r.emi * n);
          expect(r.emi).toBeGreaterThanOrEqual(0);
          // rounding the EMI to a rupee can shave at most ₹0.50 × n off the total
          expect(r.totalInterest).toBeGreaterThanOrEqual(-50 * n);
        },
      ),
    );
  });

  it('carries the SH §9 loan presets', () => {
    expect(EMI_LOAN_TYPES.personal.defaultAmount).toBe(rupees(20_000));
    expect(EMI_LOAN_TYPES.personal.tenureMonthsOptions).toEqual([3, 6, 9, 12, 18, 24]);
    expect(EMI_LOAN_TYPES.home.defaultTenureMonths).toBe(240);
    expect(EMI_LOAN_TYPES.card.defaultRateBps).toBe(1_500);
  });
});

describe('emiShareOfSalaryPercent (SH §9 tip)', () => {
  it('is EMI ÷ salary as a whole percent', () => {
    expect(emiShareOfSalaryPercent(rupees(3_571), rupees(32_000))).toBe(11);
    expect(emiShareOfSalaryPercent(rupees(3_571), paise(0))).toBeNull();
  });
});
