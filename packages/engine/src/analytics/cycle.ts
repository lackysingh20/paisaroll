/** Cycle data shared by the analytics rules. */
import type { CategoryId } from '../categories';
import { daysBetween, type LocalDate } from '../dates';
import type { Paise } from '../money';
import type { Cycle } from '../tracker';

export type CycleSpan = Pick<Cycle, 'start' | 'end'>;

export interface CycleExpense {
  amount: Paise;
  on: LocalDate;
  category: CategoryId;
  /** Local hour (0–23) the money was spent, when known. */
  hour?: number;
  /** Marked as a subscription or auto-pay. */
  subscription?: boolean;
}

/** An earlier full cycle (tracked from its first day), for "usual" comparisons. */
export interface PastCycle {
  start: LocalDate;
  expenses: readonly Pick<CycleExpense, 'amount' | 'on' | 'category'>[];
}

export const total = (xs: readonly { amount: Paise }[]): number =>
  xs.reduce((s, e) => s + e.amount, 0);

/**
 * An earlier cycle's expenses up to the same point as this one: the whole cycle once this one has
 * closed, otherwise up to the same day of the cycle (PROPOSED). Rent paid on day 1 then compares
 * with rent paid on day 1.
 */
export function samePoint(
  past: PastCycle,
  cycle: CycleSpan,
  asOf: LocalDate,
): PastCycle['expenses'] {
  if (asOf >= cycle.end) return past.expenses;
  const day = daysBetween(cycle.start, asOf);
  return past.expenses.filter((e) => daysBetween(past.start, e.on) <= day);
}
