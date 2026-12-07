/**
 * Insight formulas (SH §12.6). Thresholds that assumed 50·30·20 are re-based on PaisaRoll buckets
 * in config once signed off; these two don't depend on them.
 */
import { roundDivHalfUp, type Paise } from './money';

/** Cycles in the user's "usual" (SH §12.6, §12.8). */
export const USUAL_CYCLES = 3;

/** Days of work = spend ÷ (salary ÷ 30), to one decimal (returned in tenths). Null without a salary. */
export function daysOfWork(spend: Paise, salary: Paise | null): { tenths: number } | null {
  if (!salary) return null;
  return { tenths: roundDivHalfUp(spend * 300, salary) };
}

/**
 * vs usual = (this cycle − average of the last 3 cycles) ÷ that average, in basis points.
 * `previous` is oldest first; fewer than 3 cycles are averaged as they are and `cycles` says how
 * many (pending sign-off). Null when there is no usual spend to compare with.
 */
export function vsUsual(
  thisCycle: Paise,
  previous: readonly Paise[],
): { changeBps: number; cycles: number } | null {
  const last = previous.slice(-USUAL_CYCLES);
  const sum = last.reduce((s, p) => s + p, 0);
  if (sum === 0) return null;
  return {
    changeBps: roundDivHalfUp((thisCycle * last.length - sum) * 10_000, sum),
    cycles: last.length,
  };
}
