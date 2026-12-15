/**
 * P-EMI's inputs and result (PRD §11). The maths and the SH §9 presets are the engine's; this file
 * adds what the screen needs around them: tenure chips, slider steps and analytics bands.
 */
import { EMI_LOAN_TYPES, emi, paise, type EmiResult, type Paise } from '@paisaroll/engine';

export type LoanType = keyof typeof EMI_LOAN_TYPES;

/** In the order of the loan-type control. */
export const LOAN_TYPES: readonly LoanType[] = ['home', 'personal', 'card'];

export interface EmiInputs {
  loanType: LoanType;
  amountPaise: number;
  /** 8.5% = 850. */
  rateBps: number;
  months: number;
}

export function initialInputs(loanType: LoanType): EmiInputs {
  const p = EMI_LOAN_TYPES[loanType];
  return {
    loanType,
    amountPaise: p.defaultAmount,
    rateBps: p.defaultRateBps,
    months: p.defaultTenureMonths,
  };
}

/**
 * Tenure chips. PRD §11 gives home loans 5–30 years and card loans 3–24 months as ranges; the chips
 * (every 5 years; the personal-loan months for cards) are the owner's choice of 2026-12-15.
 */
export function tenureChoices(loanType: LoanType): readonly number[] {
  if (loanType === 'home') return [60, 120, 180, 240, 300, 360];
  return EMI_LOAN_TYPES.personal.tenureMonthsOptions ?? [];
}

/** Amount slider positions: 100 equal steps from the minimum to the maximum. */
export function amountSteps(loanType: LoanType): readonly Paise[] {
  const { minAmount, maxAmount } = EMI_LOAN_TYPES[loanType];
  const step = (maxAmount - minAmount) / 99;
  return Array.from({ length: 100 }, (_, i) =>
    paise(i === 99 ? maxAmount : Math.round((minAmount + step * i) / 100_000) * 100_000),
  );
}

/** Interest slider positions in 0.1% steps (owner, 2026-12-15). */
export function rateSteps(loanType: LoanType): readonly number[] {
  const { minRateBps, maxRateBps } = EMI_LOAN_TYPES[loanType];
  return Array.from({ length: (maxRateBps - minRateBps) / 10 + 1 }, (_, i) => minRateBps + i * 10);
}

export function amountInRange(loanType: LoanType, amountPaise: number): boolean {
  const { minAmount, maxAmount } = EMI_LOAN_TYPES[loanType];
  return amountPaise >= minAmount && amountPaise <= maxAmount;
}

export function rateInRange(loanType: LoanType, rateBps: number): boolean {
  const { minRateBps, maxRateBps } = EMI_LOAN_TYPES[loanType];
  return Number.isInteger(rateBps) && rateBps >= minRateBps && rateBps <= maxRateBps;
}

/** The result card's values, or null while an input is outside its range. */
export function calculate(inputs: EmiInputs): EmiResult | null {
  if (!amountInRange(inputs.loanType, inputs.amountPaise)) return null;
  if (!rateInRange(inputs.loanType, inputs.rateBps)) return null;
  return emi({
    principal: paise(inputs.amountPaise),
    annualRateBps: inputs.rateBps,
    months: inputs.months,
  });
}

/** events.md §3 `amount_band`. */
export function amountBand(amountPaise: number): string {
  const r = amountPaise / 100;
  if (r < 100) return 'lt_100';
  if (r < 500) return '100_499';
  if (r < 1_000) return '500_999';
  if (r < 5_000) return '1k_4k';
  if (r < 10_000) return '5k_9k';
  if (r < 25_000) return '10k_24k';
  if (r < 50_000) return '25k_49k';
  if (r < 1_00_000) return '50k_99k';
  return '1l_plus';
}

/**
 * `rate_band` for `emi_calculated`. PROPOSED: events.md §4.8 names the property but not its bands;
 * whole percents in fives (status file, PROPOSED table).
 */
export function rateBand(rateBps: number): string {
  const pct = Math.floor(rateBps / 100);
  if (pct < 10) return 'lt_10';
  if (pct >= 30) return '30_plus';
  const low = pct - (pct % 5);
  return `${low}_${low + 4}`;
}
