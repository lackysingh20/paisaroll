/** IST days and the labels built from them (copy-style §8; offline-sync §9). */
import {
  addDays,
  dayOfWeek,
  entryDateStatus,
  localDate,
  type LocalDate,
  type SalaryDay,
} from '@paisaroll/engine';

/** Asia/Kolkata is UTC+05:30 with no daylight saving. */
const IST_OFFSET_MS = 330 * 60_000;

/** Today in IST, whatever time zone the phone is set to. */
export function istToday(nowMs: number): LocalDate {
  return localDate(new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10));
}

/** The IST wall-clock time of an instant, in 12-hour parts ("1:15 pm", "9 pm"). */
export function istClock(ms: number): { hour: number; minute: number; pm: boolean } {
  const t = new Date(ms + IST_OFFSET_MS);
  const h = t.getUTCHours();
  return { hour: h % 12 === 0 ? 12 : h % 12, minute: t.getUTCMinutes(), pm: h >= 12 };
}

/**
 * Dates an entry can be saved on, newest first: today back to the cycle start, plus the cycle that
 * just closed until salary day + 6 (CL 63). Never the future.
 */
export function allowedEntryDates(today: LocalDate, salaryDay: SalaryDay): LocalDate[] {
  const out: LocalDate[] = [];
  for (let d = today; ; d = addDays(d, -1)) {
    const status = entryDateStatus(d, today, salaryDay);
    if (status !== 'current' && status !== 'late_closed') return out;
    out.push(d);
  }
}

const parts = (d: LocalDate) => ({ y: +d.slice(0, 4), m: +d.slice(5, 7), day: +d.slice(8, 10) });

/** "1–30 Nov" or "28 Nov – 27 Dec", with the year only when it isn't this year. */
export type CycleRange =
  | { kind: 'sameMonth'; startDay: number; endDay: number; month: number; year: number | null }
  | {
      kind: 'twoMonths';
      startDay: number;
      startMonth: number;
      /** Each end shows its year only when that isn't this year ("28 Dec 2026 – 27 Jan"). */
      startYear: number | null;
      endDay: number;
      endMonth: number;
      endYear: number | null;
    };

export function cycleRange(start: LocalDate, end: LocalDate, today: LocalDate): CycleRange {
  const s = parts(start);
  const e = parts(end);
  const y = parts(today).y;
  const yearOf = (n: number) => (n === y ? null : n);
  return s.m === e.m && s.y === e.y
    ? { kind: 'sameMonth', startDay: s.day, endDay: e.day, month: s.m, year: yearOf(e.y) }
    : {
        kind: 'twoMonths',
        startDay: s.day,
        startMonth: s.m,
        startYear: yearOf(s.y),
        endDay: e.day,
        endMonth: e.m,
        endYear: yearOf(e.y),
      };
}

/** A day group's heading: Today, Yesterday, or "Sat 28 Nov". `weekday` is 0 = Sunday. */
export type DayHeading =
  | { kind: 'today' }
  | { kind: 'yesterday' }
  | { kind: 'date'; weekday: number; day: number; month: number; year: number | null };

export function dayHeading(d: LocalDate, today: LocalDate): DayHeading {
  if (d === today) return { kind: 'today' };
  if (d === addDays(today, -1)) return { kind: 'yesterday' };
  const p = parts(d);
  return {
    kind: 'date',
    weekday: dayOfWeek(d),
    day: p.day,
    month: p.m,
    year: p.y === parts(today).y ? null : p.y,
  };
}

/**
 * The salary day behind a cycle. A short month only ever moves salary day earlier (29–31 → its
 * last day), so the later of the two ends' days is the salary day.
 */
export function salaryDayOf(cycle: { start: string; nextSalaryDate: string }): SalaryDay {
  return Math.max(+cycle.start.slice(8, 10), +cycle.nextSalaryDate.slice(8, 10));
}

/** Day 1 is the cycle's first. */
export function dayOfCycle(start: LocalDate, today: LocalDate): number {
  return (Date.parse(today) - Date.parse(start)) / 86_400_000 + 1;
}
