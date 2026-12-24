/** Calendar arithmetic on YYYY-MM-DD strings. The api's days are IST (engine-spec §1.3). */
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;

export const istDate = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 10);
export const addDays = (day, n) =>
  new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/** The same day `n` months on; the month's last day when it is shorter. `day` is 1–31. */
export function monthsOn(date, n, day = Number(date.slice(8))) {
  const [y, m] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  return `${last.toISOString().slice(0, 8)}${String(Math.min(day, last.getUTCDate())).padStart(2, '0')}`;
}
