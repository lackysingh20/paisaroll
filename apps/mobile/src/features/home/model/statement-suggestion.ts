/**
 * I05, the statement-suggestion card's rule (owner, conflict-log 89): tracker days 8–21, when fewer
 * than 4 of the last 7 days have an entry, at most once per 30 days.
 *
 * PROPOSED readings: day 1 is the day the tracker was set up (`trackingSince`), the last 7 days
 * include today, and all days are IST.
 */
import { daysBetween, type LocalDate } from '@paisaroll/engine';

const FIRST_DAY = 8;
const LAST_DAY = 21;
export const LOOKBACK_DAYS = 7;
const ENOUGH_LOGGED_DAYS = 4;
const COOLDOWN_DAYS = 30;

export interface SuggestionInput {
  today: LocalDate;
  trackingSince: LocalDate;
  /** How many of the last 7 days have an entry. */
  loggedDays: number;
  /** The day the card was last shown; null: never. */
  lastShown: LocalDate | null;
}

export function statementSuggestionDue(x: SuggestionInput): boolean {
  const trackerDay = daysBetween(x.trackingSince, x.today) + 1;
  if (trackerDay < FIRST_DAY || trackerDay > LAST_DAY) return false;
  if (x.loggedDays >= ENOUGH_LOGGED_DAYS) return false;
  return x.lastShown === null || daysBetween(x.lastShown, x.today) >= COOLDOWN_DAYS;
}
