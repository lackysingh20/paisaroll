import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  amountToWords,
  formatInr,
  formatInrCompact,
  paise,
  percentOf,
  roundDivHalfUp,
  rupees,
  toRupeesRounded,
} from '../src/money';

describe('Paise', () => {
  it('accepts safe integers and rejects fractions, NaN and unsafe values', () => {
    expect(paise(0)).toBe(0);
    expect(paise(-500)).toBe(-500);
    expect(() => paise(1.5)).toThrow(RangeError);
    expect(() => paise(Number.NaN)).toThrow(RangeError);
    expect(() => paise(2 ** 53)).toThrow(RangeError);
  });

  it('converts rupees to paise', () => {
    expect(rupees(50_000)).toBe(5_000_000);
    expect(rupees(0.1)).toBe(10);
    expect(rupees(19.99)).toBe(1_999);
    expect(() => rupees(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('roundDivHalfUp', () => {
  it('rounds exact halves up, like Excel ROUND on non-negative money', () => {
    expect(roundDivHalfUp(5, 2)).toBe(3);
    expect(roundDivHalfUp(4, 2)).toBe(2);
    expect(roundDivHalfUp(7, 3)).toBe(2);
    expect(roundDivHalfUp(-5, 2)).toBe(-2);
  });

  it('rejects a non-positive divisor', () => {
    expect(() => roundDivHalfUp(1, 0)).toThrow(RangeError);
  });

  it('equals floor(n/d + 1/2) computed exactly', () => {
    const exact = (n: number, d: number): number => {
      const num = 2n * BigInt(n) + BigInt(d);
      const den = 2n * BigInt(d);
      let q = num / den;
      if (num % den !== 0n && num < 0n) q -= 1n;
      return Number(q);
    };
    fc.assert(
      fc.property(
        fc.integer({ min: -1e15, max: 1e15 }),
        fc.integer({ min: 1, max: 1e9 }),
        (n, d) => {
          expect(roundDivHalfUp(n, d)).toBe(exact(n, d));
        },
      ),
    );
  });
});

describe('percentOf (basis points)', () => {
  // PR-BRD §03: 15% of ₹50,000 = ₹7,500; 5% of ₹50,000 = ₹2,500
  it('takes a basis-point share of an amount in paise', () => {
    expect(percentOf(rupees(50_000), 1_500)).toBe(rupees(7_500));
    expect(percentOf(rupees(50_000), 500)).toBe(rupees(2_500));
    expect(percentOf(paise(1), 5_000)).toBe(1); // half a paisa rounds up
    expect(percentOf(paise(3), 5_000)).toBe(2);
  });

  it('is never negative for non-negative amounts', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1e12 }),
        fc.integer({ min: 0, max: 10_000 }),
        (a, b) => {
          const r = percentOf(paise(a), b);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThanOrEqual(a);
        },
      ),
    );
  });
});

describe('toRupeesRounded', () => {
  it('rounds half away from zero', () => {
    expect(toRupeesRounded(paise(149))).toBe(1);
    expect(toRupeesRounded(paise(150))).toBe(2);
    expect(toRupeesRounded(paise(-150))).toBe(-2);
    expect(toRupeesRounded(paise(-149))).toBe(-1);
    expect(toRupeesRounded(paise(0))).toBe(0);
  });
});

describe('formatInr (Indian grouping)', () => {
  it.each([
    [0, '₹0'],
    [5, '₹5'],
    [999, '₹999'],
    [1_000, '₹1,000'],
    [23_500, '₹23,500'],
    [1_00_000, '₹1,00,000'],
    [3_00_000, '₹3,00,000'],
    [12_34_567, '₹12,34,567'],
    [1_00_00_000, '₹1,00,00,000'],
    [-500, '−₹500'],
  ])('%d rupees → %s', (r, s) => {
    expect(formatInr(rupees(r))).toBe(s);
  });

  it('F-2, F-3: the minus sign is U+2212 (copy-style §8, engine-spec D-1); a ₹0 rounded amount has no sign', () => {
    expect(formatInr(rupees(-250))).toBe('−₹250');
    expect(formatInr(rupees(-250)).codePointAt(0)).toBe(0x2212);
    expect(formatInr(paise(-40))).toBe('₹0');
    expect(formatInrCompact(paise(-40))).toBe('₹0');
  });

  it('shows rounded rupees, never paise', () => {
    expect(formatInr(paise(1_00_050))).toBe('₹1,001');
    expect(formatInr(paise(1_00_049))).toBe('₹1,000');
  });
});

describe('formatInrCompact (no Intl: Hermes lacks compact notation)', () => {
  it.each([
    [45_000, '₹45,000'],
    [99_999, '₹99,999'],
    [1_00_000, '₹1L'],
    [1_20_000, '₹1.2L'],
    [1_25_000, '₹1.3L'],
    [1_24_999, '₹1.2L'],
    [99_94_999, '₹99.9L'],
    [99_95_000, '₹1Cr'],
    [2_50_00_000, '₹2.5Cr'],
    [1_00_00_00_000, '₹100Cr'],
    [-1_20_000, '−₹1.2L'],
    [-45_000, '−₹45,000'],
  ])('%d rupees → %s', (r, s) => {
    expect(formatInrCompact(rupees(r))).toBe(s);
  });
});

describe('amountToWords (screen readers, Indian system)', () => {
  it.each([
    [0, 'zero rupees'],
    [1, 'one rupee'],
    [2, 'two rupees'],
    [15, 'fifteen rupees'],
    [25, 'twenty-five rupees'],
    [100, 'one hundred rupees'],
    [250, 'two hundred fifty rupees'],
    [1_000, 'one thousand rupees'],
    [23_500, 'twenty-three thousand five hundred rupees'],
    [1_00_000, 'one lakh rupees'],
    [1_20_500, 'one lakh twenty thousand five hundred rupees'],
    [3_00_000, 'three lakh rupees'],
    [1_00_00_000, 'one crore rupees'],
    [2_50_00_000, 'two crore fifty lakh rupees'],
    [1_00_00_00_000, 'one hundred crore rupees'],
    [
      12_34_56_78_901,
      'one thousand two hundred thirty-four crore fifty-six lakh seventy-eight thousand nine hundred one rupees',
    ],
    [-500, 'minus five hundred rupees'],
  ])('%d rupees → %s', (r, s) => {
    expect(amountToWords(rupees(r))).toBe(s);
  });

  it('reads the rounded rupee value', () => {
    expect(amountToWords(paise(150))).toBe('two rupees');
  });
});
