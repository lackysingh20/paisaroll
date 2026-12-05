/** Monthly allocation (PR-BRD §03), same order and formulas as PR-XLSX "Scenario tests". */
import { BENCHMARKS_V1, type Rules } from './benchmarks';
import { paise, percentOf, type Paise } from './money';

export interface AllocationInput {
  /** S: monthly in-hand salary. */
  salary: Paise;
  /** M: confirmed mandatory expenses, including insurance and debt. */
  mandatory: Paise;
  /** E: opening liquid emergency balance. */
  emergencyOpening: Paise;
  /** R: opening Monthly Roll. */
  rollOpening: Paise;
}

export interface Allocation {
  emergencyTarget: Paise;
  /** Complete at start of cycle if S > 0 and E ≥ target. */
  emergencyComplete: boolean;
  rollCap: Paise;
  emergency: Paise;
  lifestyle: Paise;
  roll: Paise;
  /** Investment capacity: whatever is left. A plan, never a completed investment. */
  investment: Paise;
  deficit: Paise;
}

const pos = (x: number): Paise => paise(x > 0 ? x : 0);

/**
 * Priority in shortfall: mandatory, emergency, lifestyle, Roll, investments (PR-BRD §03).
 * Emergency = min(15% S, max(0, 6S − E), available). Lifestyle = min(10% S, remaining).
 * Roll = min(rate × S, max(0, cap − R), remaining), rate 5% before emergency completion, 10% after.
 * Investment = remaining. Deficit = max(0, M − S).
 */
export function allocate(input: AllocationInput, rules: Rules = BENCHMARKS_V1.rules): Allocation {
  const { salary: S, mandatory: M, emergencyOpening: E, rollOpening: R } = input;
  if (S < 0 || M < 0 || E < 0 || R < 0)
    throw new RangeError('allocation inputs must not be negative');
  const emergencyTarget = paise(S * rules.emergencyTargetMultiple);
  const rollCap = paise(S * rules.rollCapMultiple);
  const emergencyComplete = S > 0 && E >= emergencyTarget;
  let left = pos(S - M);
  const emergency = Math.min(
    percentOf(S, rules.emergencyRateBps),
    pos(emergencyTarget - E),
    left,
  ) as Paise;
  left = paise(left - emergency);
  const lifestyle = Math.min(percentOf(S, rules.lifestyleRateBps), left) as Paise;
  left = paise(left - lifestyle);
  const rate = emergencyComplete
    ? rules.rollRateAfterEmergencyCompleteBps
    : rules.rollRateBeforeEmergencyCompleteBps;
  const roll = Math.min(percentOf(S, rate), pos(rollCap - R), left) as Paise;
  left = paise(left - roll);
  return {
    emergencyTarget,
    emergencyComplete,
    rollCap,
    emergency,
    lifestyle,
    roll,
    investment: left,
    deficit: pos(M - S),
  };
}
