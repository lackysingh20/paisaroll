/** EMI calculator (SH §9). Its loan button stays hidden until Phase 2 (master plan §3 H). */
import { paise, roundDivHalfUp, rupees, type Bps, type Paise } from './money';

export interface EmiInput {
  principal: Paise;
  /** Yearly interest rate in basis points: 24% = 2400. */
  annualRateBps: Bps;
  months: number;
}

export interface EmiResult {
  emi: Paise;
  totalPayable: Paise;
  totalInterest: Paise;
}

/**
 * EMI = P × r × (1 + r)^n ÷ ((1 + r)^n − 1), r = yearly rate ÷ 12 ÷ 100; P ÷ n when r = 0.
 * EMI rounded to the nearest rupee; total = EMI × n; interest = total − P. (SH §9)
 */
export function emi({ principal, annualRateBps, months }: EmiInput): EmiResult {
  if (principal < 0) throw new RangeError('principal must not be negative');
  if (!Number.isInteger(annualRateBps) || annualRateBps < 0)
    throw new RangeError('rate must be a non-negative integer bps');
  if (!Number.isInteger(months) || months < 1)
    throw new RangeError('months must be a whole number ≥ 1');
  const r = annualRateBps / 10_000 / 12;
  const raw =
    r === 0 ? principal / months : (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
  const e = rupees(Math.round(raw / 100));
  const total = paise(e * months);
  return { emi: e, totalPayable: total, totalInterest: paise(total - principal) };
}

/** "This EMI is 11% of your salary" (SH §9): EMI ÷ salary as a whole percent; null without a salary. */
export function emiShareOfSalaryPercent(e: Paise, salary: Paise): number | null {
  return salary > 0 ? roundDivHalfUp(e * 100, salary) : null;
}

/** SH §9 tip: "Lenders usually prefer total EMIs under 40%." */
export const LENDER_PREFERRED_EMI_SHARE_BPS: Bps = 4_000;

export interface EmiLoanPreset {
  defaultAmount: Paise;
  minAmount: Paise;
  maxAmount: Paise;
  defaultTenureMonths: number;
  /** Either a fixed list of choices or a continuous range. */
  tenureMonthsOptions?: number[];
  minTenureMonths: number;
  maxTenureMonths: number;
  defaultRateBps: Bps;
  minRateBps: Bps;
  maxRateBps: Bps;
}

/** SH §9 loan-type presets for the calculator sliders. */
export const EMI_LOAN_TYPES: Record<'home' | 'personal' | 'card', EmiLoanPreset> = {
  home: {
    defaultAmount: rupees(30_00_000),
    minAmount: rupees(1_00_000),
    maxAmount: rupees(1_00_00_000),
    defaultTenureMonths: 240,
    minTenureMonths: 60,
    maxTenureMonths: 360,
    defaultRateBps: 850,
    minRateBps: 600,
    maxRateBps: 1_500,
  },
  personal: {
    defaultAmount: rupees(20_000),
    minAmount: rupees(5_000),
    maxAmount: rupees(5_00_000),
    defaultTenureMonths: 6,
    tenureMonthsOptions: [3, 6, 9, 12, 18, 24],
    minTenureMonths: 3,
    maxTenureMonths: 24,
    defaultRateBps: 2_400,
    minRateBps: 1_200,
    maxRateBps: 3_600,
  },
  card: {
    defaultAmount: rupees(50_000),
    minAmount: rupees(5_000),
    maxAmount: rupees(5_00_000),
    defaultTenureMonths: 12,
    minTenureMonths: 3,
    maxTenureMonths: 24,
    defaultRateBps: 1_500,
    minRateBps: 1_200,
    maxRateBps: 4_200,
  },
};
