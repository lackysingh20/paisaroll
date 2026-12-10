/**
 * No-spend days (conflict log 33, owner 2026-12-06). The user taps "No spend today": it counts as
 * that day's entry for the streak and earns the no_spend_day coins (5, at most 8 a month, once a
 * day). A day with nothing logged earns nothing. An expense dated on a marked day, added afterwards,
 * clears the mark (conflict log 70, owner 2026-12-10).
 */
import type { LocalDate } from '../dates';
import { reverse, type CoinEntry, type CoinLedger } from './coins';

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

/**
 * Conflict log 70 (owner, 2026-12-10; engine-spec §12.3 rule 4): an expense dated on a day marked
 * "No spend today", added afterwards (later that day, backdated, or a late entry under CL 63), clears
 * the mark and reverses that day's no_spend_day coins under the CL 34 rule: only the coins still
 * unspent, so the balance never goes below zero. The streak day stays counted, because the tap was
 * logged that day, so callers keep the tap for the streak and the salary-credit look-back and drop the
 * day from the no-spend count, the No-Spend Hero badge and the day map.
 *
 * The day's coins are the no_spend_day earn dated that day (the tap is accepted only for today, and
 * its coins are earned on the tap's day). A mark that earned nothing (a limit was hit), or whose coins
 * were already taken back, is cleared with no reversal.
 */
export function clearNoSpendMark(x: {
  ledger: CoinLedger;
  /** The date of the expense being added. */
  expenseOn: LocalDate;
  /** Days that still carry a "No spend today" mark. */
  markedDays: readonly LocalDate[];
  /** The day of the reversal. */
  today: LocalDate;
  /** Id for the reversal entry. */
  id: string;
}): { cleared: boolean; coins: number; reversal: CoinEntry | null } {
  if (!x.markedDays.includes(x.expenseOn)) return { cleared: false, coins: 0, reversal: null };
  const earned = x.ledger.find(
    (e) => e.type === 'earn' && e.reason === 'no_spend_day' && e.on === x.expenseOn,
  );
  if (!earned) return { cleared: true, coins: 0, reversal: null };
  const r = reverse(x.ledger, { earnId: earned.id, on: x.today, id: x.id });
  return { cleared: true, coins: r.coins, reversal: r.entry };
}
