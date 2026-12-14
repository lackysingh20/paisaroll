import { addDays, clampedDate, type LocalDate } from '@paisaroll/engine';

/**
 * Which due date a bill is on (PRD §6.16; owner ruling 2026-12-11, replacing PQ-29's proposal):
 * a bill shows its next due date and can be marked paid early; paid shows until that date passes;
 * a missed date shows "Not marked paid yet" until the next one arrives. Due day 31 is the last day
 * of a short month (PRD §6.17). Pure, so the reminder jobs (M3) use the same rules.
 */
export interface BillTerms {
  dueDay: number;
  repeatsMonthly: boolean;
  /** The IST day the bill was added. Earlier due dates are not owed. */
  startsOn: LocalDate;
}

export type OccurrenceStatus = 'unpaid' | 'paid' | 'skipped';

export interface SettledOccurrence {
  dueDate: LocalDate;
  status: 'paid' | 'skipped';
  settledOn: LocalDate;
}

export interface Occurrence {
  dueDate: LocalDate;
  status: OccurrenceStatus;
  settledOn: LocalDate | null;
}

const ym = (d: LocalDate) => [+d.slice(0, 4), +d.slice(5, 7)] as const;

function dueOnOrAfter(d: LocalDate, dueDay: number): LocalDate {
  const [y, m] = ym(d);
  const here = clampedDate(y, m, dueDay);
  return here >= d ? here : clampedDate(y, m + 1, dueDay);
}

const firstDue = (t: BillTerms) => dueOnOrAfter(t.startsOn, t.dueDay);

/** The bill's last due date before `d`, or null before its first. */
function dueBefore(d: LocalDate, t: BillTerms): LocalDate | null {
  const first = firstDue(t);
  if (d <= first) return null;
  if (!t.repeatsMonthly) return first;
  const [y, m] = ym(d);
  const here = clampedDate(y, m, t.dueDay);
  return here < d ? here : clampedDate(y, m - 1, t.dueDay);
}

/** The bill's first due date from `d` on, or null once a one-off bill's date has passed. */
function dueFrom(d: LocalDate, t: BillTerms): LocalDate | null {
  const first = firstDue(t);
  if (d <= first) return first;
  return t.repeatsMonthly ? dueOnOrAfter(d, t.dueDay) : null;
}

/**
 * A due date is settled by the latest paid or skipped row after the due date before it, up to it.
 * So a payment made before the due day was edited still covers this month (Proposed).
 */
function occurrenceAt(
  due: LocalDate,
  t: BillTerms,
  rows: readonly SettledOccurrence[],
): Occurrence {
  const prev = dueBefore(due, t);
  const row = rows
    .filter((r) => r.dueDate <= due && (prev === null || r.dueDate > prev))
    .reduce<SettledOccurrence | null>(
      (a, r) => (a === null || r.dueDate > a.dueDate ? r : a),
      null,
    );
  return row
    ? { dueDate: due, status: row.status, settledOn: row.settledOn }
    : { dueDate: due, status: 'unpaid', settledOn: null };
}

/** The occurrence the bill shows today (contract `Bill.current`) and its next due date. */
export function billState(
  t: BillTerms,
  rows: readonly SettledOccurrence[],
  today: LocalDate,
): { current: Occurrence; nextDueDate: LocalDate } {
  const next = dueFrom(today, t);
  const prev = dueBefore(today, t);
  if (prev !== null && (next === null || today < next)) {
    const missed = occurrenceAt(prev, t, rows);
    if (missed.status === 'unpaid' || next === null) {
      return { current: missed, nextDueDate: next ?? prev };
    }
  }
  return { current: occurrenceAt(next!, t, rows), nextDueDate: next! };
}

/** Due dates in [from, before) that are owed and not settled: "unpaid bills" (PRD §6.18 rule 6). */
export function unpaidDueDates(
  t: BillTerms,
  rows: readonly SettledOccurrence[],
  from: LocalDate,
  before: LocalDate,
): LocalDate[] {
  const out: LocalDate[] = [];
  let due = dueFrom(from, t);
  while (due !== null && due < before) {
    if (occurrenceAt(due, t, rows).status === 'unpaid') out.push(due);
    due = t.repeatsMonthly ? dueOnOrAfter(addDays(due, 1), t.dueDay) : null;
  }
  return out;
}
