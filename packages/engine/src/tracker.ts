/**
 * Expense tracker core (SH §10.7): salary cycle, balance with the salary-credit rule, outdated
 * state, left until salary and ₹ a day.
 */
import { addDays, clampedDate, daysBetween, type LocalDate } from './dates';
import { paise, type Paise } from './money';

/** Salary arrives on this day of the month (1–31); 29–31 fall on the last day of shorter months. */
export type SalaryDay = number;

export interface Cycle {
  start: LocalDate;
  /** The day before the next salary day. */
  end: LocalDate;
  nextSalary: LocalDate;
}

/** The salary cycle containing `today`: from salary day to the day before the next one. */
export function cycleOf(today: LocalDate, salaryDay: SalaryDay): Cycle {
  if (!(Number.isInteger(salaryDay) && salaryDay >= 1 && salaryDay <= 31))
    throw new RangeError(`salary day must be 1–31, got ${salaryDay}`);
  const y = +today.slice(0, 4);
  const m = +today.slice(5, 7);
  const thisMonth = clampedDate(y, m, salaryDay);
  const [sy, sm] = today >= thisMonth ? [y, m] : [y, m - 1];
  const start = clampedDate(sy, sm, salaryDay);
  const nextSalary = clampedDate(sy, sm + 1, salaryDay);
  return { start, end: addDays(nextSalary, -1), nextSalary };
}

/** Days the salary-credit rule looks back for a logged expense. */
export const SALARY_CREDIT_LOOKBACK_DAYS = 5;
/** A balance this many days old with no entries since is outdated (SH §10.6). */
export const BALANCE_STALE_DAYS = 8;

/** Salary is added on salary day only if an expense was logged in the 5 days before it. */
export function salaryCreditDue(
  salaryDate: LocalDate,
  expenseLoggedOn: readonly LocalDate[],
): boolean {
  const from = addDays(salaryDate, -SALARY_CREDIT_LOOKBACK_DAYS);
  return expenseLoggedOn.some((d) => d >= from && d < salaryDate);
}

export interface TrackerEntry {
  kind: 'expense' | 'income';
  amount: Paise;
  /** The date the money moved. */
  on: LocalDate;
  /** The local date the user logged it. */
  loggedOn: LocalDate;
  /** When it was logged (any monotonic clock, e.g. epoch ms), to order it against a balance update. */
  loggedAt: number;
}

export interface BalanceInput {
  /** The last balance the user entered, and when. */
  balance: { amount: Paise; setOn: LocalDate; setAt: number };
  salary: Paise;
  salaryDay: SalaryDay;
  today: LocalDate;
  entries: readonly TrackerEntry[];
}

export interface BalanceResult {
  balance: Paise;
  /** Salary days since the balance was set on which salary was added. */
  credited: LocalDate[];
  /** Salary days on which salary was not added (no recent expense). */
  skipped: LocalDate[];
  /** Show "Update your balance" instead of the balance card (SH §10.6). */
  outdated: boolean;
}

/**
 * Balance = last entered balance + salary credits since + income − expenses since (SH §10.7).
 * An entry moves the balance if its date is after the balance date, or it is the same day and was
 * logged after the balance was set: the bank balance the user typed already includes earlier spends.
 */
export function currentBalance(x: BalanceInput): BalanceResult {
  const { balance, salary, salaryDay, today, entries } = x;
  const since = (e: TrackerEntry) =>
    e.on > balance.setOn || (e.on === balance.setOn && e.loggedAt > balance.setAt);
  const expenseLoggedOn = entries.filter((e) => e.kind === 'expense').map((e) => e.loggedOn);

  const credited: LocalDate[] = [];
  const skipped: LocalDate[] = [];
  for (let s = cycleOf(balance.setOn, salaryDay).nextSalary; s <= today;) {
    (salaryCreditDue(s, expenseLoggedOn) ? credited : skipped).push(s);
    s = cycleOf(s, salaryDay).nextSalary;
  }

  let total = balance.amount + credited.length * salary;
  for (const e of entries) if (since(e)) total += e.kind === 'income' ? e.amount : -e.amount;

  const stale =
    daysBetween(balance.setOn, today) >= BALANCE_STALE_DAYS &&
    !entries.some(since);
  return { balance: paise(total), credited, skipped, outdated: skipped.length > 0 || stale };
}

/** Left until salary = balance − unpaid bills due before salary − set-aside not yet deposited. */
export function leftUntilSalary(x: {
  balance: Paise;
  billsDue: Paise;
  setAsideRemaining: Paise;
}): Paise {
  return paise(x.balance - x.billsDue - x.setAsideRemaining);
}

/** ₹ a day = left ÷ days to salary (today counts), floored to the paisa, never below ₹0. */
export function perDay(
  left: Paise,
  today: LocalDate,
  salaryDay: SalaryDay,
): { perDay: Paise; daysToSalary: number; updateBalance: boolean } {
  const daysToSalary = daysBetween(today, cycleOf(today, salaryDay).nextSalary);
  return left < 0
    ? { perDay: paise(0), daysToSalary, updateBalance: true }
    : { perDay: paise(Math.floor(left / daysToSalary)), daysToSalary, updateBalance: false };
}
