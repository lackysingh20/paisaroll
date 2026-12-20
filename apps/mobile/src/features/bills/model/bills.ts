/** Bill rules the screens need (PRD §6.16–§6.17). */
import { CATEGORY_IDS, daysBetween, localDate, type LocalDate } from '@paisaroll/engine';

import type { components } from '@/core/api';

export type Bill = components['schemas']['Bill'];
export type BillCategory = Bill['category'];

/** Name 2–30 characters (PRD §6.17, Proposed there). */
export const BILL_NAME_MIN = 2;
export const BILL_NAME_MAX = 30;
/** PROPOSED: "Due in 2 days" up to this many days ahead; later bills say "Due 20 Dec". */
export const DUE_IN_DAYS_UP_TO = 3;

export type DueStatus =
  | { kind: 'today' }
  | { kind: 'inDays'; count: number }
  | { kind: 'on'; date: string }
  /** Past its due date and unpaid: "Not marked paid yet", never "overdue" (R5). */
  | { kind: 'notMarkedPaid' }
  | { kind: 'paid'; on: string | null }
  | { kind: 'skipped' };

export function dueStatus(bill: Bill, today: LocalDate): DueStatus {
  const { status, dueDate, settledOn } = bill.current;
  if (status === 'paid') return { kind: 'paid', on: settledOn };
  if (status === 'skipped') return { kind: 'skipped' };
  const days = daysBetween(today, localDate(dueDate));
  if (days < 0) return { kind: 'notMarkedPaid' };
  if (days === 0) return { kind: 'today' };
  if (days <= DUE_IN_DAYS_UP_TO) return { kind: 'inDays', count: days };
  return { kind: 'on', date: dueDate };
}

const byDue = (a: Bill, b: Bill) => (a.current.dueDate < b.current.dueDate ? -1 : 1);

/** Unpaid first by due date; paid and skipped bills sit in "Paid this cycle". */
export function sortBills(bills: readonly Bill[]): { unpaid: Bill[]; settled: Bill[] } {
  return {
    unpaid: bills.filter((b) => b.current.status === 'unpaid').sort(byDue),
    settled: bills.filter((b) => b.current.status !== 'unpaid').sort(byDue),
  };
}

export function nameError(name: string): 'required' | 'length' | null {
  const n = name.trim().length;
  if (n === 0) return 'required';
  return n < BILL_NAME_MIN || n > BILL_NAME_MAX ? 'length' : null;
}

export function dueDayError(day: number | null): 'required' | null {
  return day === null || day < 1 || day > 31 ? 'required' : null;
}

/** Bills by default; Rent and EMIs offered first (PRD §6.17), then the other categories. */
export function billCategories(): BillCategory[] {
  const first: BillCategory[] = ['bills', 'rent', 'emis'];
  return [...first, ...(CATEGORY_IDS as readonly BillCategory[]).filter((c) => !first.includes(c))];
}

/** P-Spends "Upcoming bills" (PRD §6.6 row 5): at most this many. */
export const UPCOMING_BILLS = 3;

/**
 * The next 3 unpaid bills due before the next salary, by due date (PRD §6.6 row 5). With no salary
 * date (the tracker summary isn't loaded), the next 3 unpaid bills: PROPOSED.
 */
export function upcomingBills(bills: readonly Bill[], nextSalaryDate: string | null): Bill[] {
  return sortBills(bills)
    .unpaid.filter((b) => nextSalaryDate === null || b.current.dueDate < nextSalaryDate)
    .slice(0, UPCOMING_BILLS);
}
