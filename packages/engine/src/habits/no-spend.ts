/**
 * No-spend days (conflict log 33, owner 2026-12-06). The user taps "No spend today": it counts as
 * that day's entry for the streak and earns the no_spend_day coins (5, at most 8 a month, once a
 * day). A day with nothing logged earns nothing.
 */
import type { LocalDate } from '../dates';

/** SH §13.6: No-Spend Hero needs 8 no-spend days in one cycle. */
export const NO_SPEND_HERO_DAYS = 8;

/** "No spend today" is allowed only for today, and only if no expense is logged for today. */
export function noSpendCheck(x: {
  day: LocalDate;
  today: LocalDate;
  expenseDays: readonly LocalDate[];
}): { ok: true } | { ok: false; reason: 'not_today' | 'has_expenses' } {
  if (x.day !== x.today) return { ok: false, reason: 'not_today' };
  if (x.expenseDays.includes(x.day)) return { ok: false, reason: 'has_expenses' };
  return { ok: true };
}

/** The No-Spend Hero badge: 8 different no-spend days within the cycle. */
export function noSpendHero(
  noSpendDays: readonly LocalDate[],
  cycle: { start: LocalDate; end: LocalDate },
): boolean {
  return (
    new Set(noSpendDays.filter((d) => d >= cycle.start && d <= cycle.end)).size >=
    NO_SPEND_HERO_DAYS
  );
}
