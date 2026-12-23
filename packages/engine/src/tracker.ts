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

/**
 * CL 63: the cycle that just closed takes entries for 7 days after its close, measured on the day
 * the entry is received, counting salary day, so the last accepted day is salary day + 6 (decided:
 * CL 63, CL 83; engine-spec §11.7 rule 2).
 */
export const LATE_ENTRY_DAYS = 7;

export type EntryDateStatus = 'current' | 'late_closed' | 'cycle_closed' | 'entry_date_in_future';

/**
 * Whether an entry dated `entryDate` can be saved on `receivedOn` (engine-spec §11.7; Sync doc §9):
 * the current cycle is open (SH §10.5); the cycle that just closed is open until salary day + 6
 * (CL 63); older dates and future dates are refused. `receivedOn` is the IST day the entry reaches
 * the server; on the phone, today.
 */
export function entryDateStatus(
  entryDate: LocalDate,
  receivedOn: LocalDate,
  salaryDay: SalaryDay,
): EntryDateStatus {
  if (entryDate > receivedOn) return 'entry_date_in_future';
  const current = cycleOf(receivedOn, salaryDay);
  if (entryDate >= current.start) return 'current';
  const closed = cycleOf(addDays(current.start, -1), salaryDay);
  return entryDate >= closed.start && receivedOn <= addDays(current.start, LATE_ENTRY_DAYS - 1)
    ? 'late_closed'
    : 'cycle_closed';
}

/** Days the salary-credit rule looks back for a logged expense or "No spend today" tap. */
export const SALARY_CREDIT_LOOKBACK_DAYS = 5;
/** A balance this many days old with no entries since is outdated (SH §10.6). */
export const BALANCE_STALE_DAYS = 8;

/**
 * Salary is added on salary day only if something was logged in the 5 days before it (SH §10.7):
 * an expense, or a "No spend today" tap (CL 33; engine-spec §11.3 rule 2, §20 D-24). `loggedOn` holds
 * the logged days of both.
 */
export function salaryCreditDue(salaryDate: LocalDate, loggedOn: readonly LocalDate[]): boolean {
  const from = addDays(salaryDate, -SALARY_CREDIT_LOOKBACK_DAYS);
  return loggedOn.some((d) => d >= from && d < salaryDate);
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
  /** The salary in force before any of `salaryChanges`. */
  salary: Paise;
  /**
   * Salary edits, with the local date each was saved. A change applies from the next salary day
   * (SH §10.7 edge cases): the credit on salary day s uses the latest change saved before s. A change
   * saved on salary day itself comes after that day's 00:05 credit, so it applies the time after.
   */
  salaryChanges?: readonly { on: LocalDate; amount: Paise }[];
  salaryDay: SalaryDay;
  today: LocalDate;
  entries: readonly TrackerEntry[];
  /**
   * The logged day of every "No spend today" tap, for the salary-credit look-back (CL 33). Include
   * taps whose mark was later cleared by an expense (CL 70): the tap was still logged that day.
   */
  noSpendLoggedOn?: readonly LocalDate[];
}

export interface BalanceResult {
  balance: Paise;
  /** Salary days since the balance was set on which salary was added. */
  credited: LocalDate[];
  /** Salary days on which salary was not added (nothing logged in the 5 days before). */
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
  const { balance, salaryDay, today, entries } = x;
  const since = (e: TrackerEntry) =>
    e.on > balance.setOn || (e.on === balance.setOn && e.loggedAt > balance.setAt);
  const loggedOn = [
    ...entries.filter((e) => e.kind === 'expense').map((e) => e.loggedOn),
    ...(x.noSpendLoggedOn ?? []),
  ];
  const salaryOn = (s: LocalDate): Paise => {
    let amount = x.salary;
    let savedOn: LocalDate | null = null;
    for (const c of x.salaryChanges ?? [])
      if (c.on < s && (savedOn === null || c.on >= savedOn)) [amount, savedOn] = [c.amount, c.on];
    return amount;
  };

  const credited: LocalDate[] = [];
  const skipped: LocalDate[] = [];
  let total: number = balance.amount;
  for (let s = cycleOf(balance.setOn, salaryDay).nextSalary; s <= today;) {
    if (salaryCreditDue(s, loggedOn)) {
      credited.push(s);
      total += salaryOn(s);
    } else skipped.push(s);
    s = cycleOf(s, salaryDay).nextSalary;
  }

  for (const e of entries) if (since(e)) total += e.kind === 'income' ? e.amount : -e.amount;

  const stale = daysBetween(balance.setOn, today) >= BALANCE_STALE_DAYS && !entries.some(since);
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
