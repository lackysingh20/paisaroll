/** IST is UTC+5:30 all year (no daylight saving). */
const IST_OFFSET_MS = 330 * 60_000;

export interface DateParts {
  day: number;
  /** 1–12. */
  month: number;
  /** Only when it isn't the current year (copy-style.md §8). */
  year: number | null;
}

/** The erase date (`DeletionRequest.scheduledFor`) as an IST calendar day; null if unreadable. */
export function deletionDateParts(iso: string, now: number): DateParts | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const date = new Date(ms + IST_OFFSET_MS);
  const year = date.getUTCFullYear();
  const thisYear = new Date(now + IST_OFFSET_MS).getUTCFullYear();
  return {
    day: date.getUTCDate(),
    month: date.getUTCMonth() + 1,
    year: year === thisYear ? null : year,
  };
}
