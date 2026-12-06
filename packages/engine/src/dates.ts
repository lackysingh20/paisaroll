/**
 * Local calendar dates as ISO strings ("2026-12-05"). The engine has no clock and no time zone:
 * callers pass the user's local date (IST by default).
 */
declare const LOCAL_DATE: unique symbol;
export type LocalDate = string & { readonly [LOCAL_DATE]: true };

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** Validate and brand an ISO calendar date. */
export function localDate(s: string): LocalDate {
  const m = ISO.exec(s);
  if (!m || toIso(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) !== s)
    throw new RangeError(`not a calendar date: ${s}`);
  return s as LocalDate;
}

function toIso(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10) as LocalDate;
}

function toMs(d: LocalDate): number {
  return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
}

export function addDays(d: LocalDate, n: number): LocalDate {
  return toIso(toMs(d) + n * DAY_MS);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

/** Days in a month; month is 1–12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "2026-12": the calendar month, for per-month limits. */
export function monthKey(d: LocalDate): string {
  return d.slice(0, 7);
}

/** A date in a month, with the day clamped to the month's last day. Month may overflow (13 → Jan). */
export function clampedDate(year: number, month: number, day: number): LocalDate {
  const y = year + Math.floor((month - 1) / 12);
  const m = ((((month - 1) % 12) + 12) % 12) + 1;
  return toIso(Date.UTC(y, m - 1, Math.min(day, daysInMonth(y, m))));
}

/** The same day n months later, clamped to the month's last day (29 Feb + 12 months → 28 Feb). */
export function addMonths(d: LocalDate, n: number): LocalDate {
  return clampedDate(+d.slice(0, 4), +d.slice(5, 7) + n, +d.slice(8, 10));
}

/** Day of the week: 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(d: LocalDate): number {
  return new Date(toMs(d)).getUTCDay();
}
