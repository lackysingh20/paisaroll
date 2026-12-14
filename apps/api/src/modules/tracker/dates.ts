import { localDate, type LocalDate } from '@paisaroll/engine';
import type { Clock } from '../../core/clock';

/**
 * Calendar days are Asia/Kolkata dates (UTC+05:30, no daylight saving); timestamps are UTC
 * (offline-sync.md §9). The engine takes these dates as `LocalDate`.
 */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** The IST calendar date of an instant. */
export function istDateOf(at: Date): LocalDate {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10) as LocalDate;
}

export function istToday(clock: Clock): LocalDate {
  return istDateOf(clock.now());
}

/** The UTC instant of 00:00 IST on `day`. */
export function istMidnight(day: LocalDate): Date {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS);
}

/** A date string from the database or a request, branded for the engine. */
export function asDate(s: string): LocalDate {
  return localDate(s);
}
