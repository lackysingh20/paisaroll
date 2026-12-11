/** Dates and numbers for staff in India: IST and Indian digit grouping (product rule 4). */

const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const dateOnly = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export const formatDateTime = (iso: string) => `${dateTime.format(new Date(iso))} IST`;
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));
export const formatCount = (n: number) => n.toLocaleString('en-IN');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function span(ms: number): string {
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours > 0) return `${hours} h`;
  return `${Math.max(1, Math.ceil(ms / 60_000))} min`;
}

/** "Due in 2 d 4 h" or "Overdue by 3 h", against a deadline (privacy queue SLA timers). */
export function timeLeft(dueIso: string, now: Date): { label: string; overdue: boolean } {
  const ms = new Date(dueIso).getTime() - now.getTime();
  return ms >= 0
    ? { label: `Due in ${span(ms)}`, overdue: false }
    : { label: `Overdue by ${span(-ms)}`, overdue: true };
}
