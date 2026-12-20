/** Plain rules behind the You screens, kept apart from React so they're tested on their own. */

/** PROPOSED role address (consents §4.1; accounts-checklist item 2). */
export const GRIEVANCE_EMAIL = 'grievance@paisaroll.com';

const LETTER = '[\\p{Script=Latin}\\p{Script=Devanagari}]';
/**
 * Contract `UpdateMeRequest.name`: 2–50 characters of letters (English, accented Latin or
 * Devanagari), spaces, apostrophes, full stops and hyphens, starting with a letter.
 */
const NAME = new RegExp(`^${LETTER}(?:${LETTER}|\\p{M}|[ '’.\\-]){1,49}$`, 'u');

export function nameError(name: string): 'invalid' | null {
  return NAME.test(name.trim()) ? null : 'invalid';
}

/** Optional (PRD §10.3); when given, the same simple shape check the sign-up profile uses. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailError(email: string): 'invalid' | null {
  const value = email.trim();
  return value === '' || EMAIL.test(value) ? null : 'invalid';
}

/**
 * The daily reminder times: 08:00–21:45 IST in 15-minute steps (contract `NotificationPrefs`;
 * PRD §10.4, Proposed). 10:00 pm to 7:59 am can't be chosen (PRD §10.10 AC6).
 */
export const DAILY_TIME_SLOTS: readonly string[] = Array.from({ length: 56 }, (_, i) => {
  const minutes = 8 * 60 + i * 15;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

/** "21:00" → "9:00 pm" (copy-style time format). */
export function formatSlot(slot: string): string {
  const [h = 0, m = 0] = slot.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * PROPOSED (PRD §10.8 "short random ID, not the phone number"): the last 8 hex digits of the user's
 * id. A UUIDv7 starts with a timestamp, so the end is the random part. The contract has no support
 * ID field yet (status file, requests).
 */
export function supportId(userId: string): string {
  return userId.replace(/-/g, '').slice(-8).toUpperCase();
}

/** "6C7D" → "6 C 7 D", so screen readers read it character by character. */
export function spellOut(value: string): string {
  return value.split('').join(' ');
}

const IST_OFFSET_MS = 330 * 60_000;

/** "2026-12-05T20:00:00Z" → "2026-12-06": the calendar date in Asia/Kolkata. */
export function istDate(iso: string): string {
  return new Date(Date.parse(iso) + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The support line is answered 9 am–9 pm IST (D12), whatever zone the phone is in. */
export function withinSupportHours(now: number): boolean {
  const ist = new Date(now + IST_OFFSET_MS);
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return minutes >= 9 * 60 && minutes < 21 * 60;
}

/** Every word of the query appears in the question or the answer. */
export function faqMatches(item: { q: string; a: string }, query: string): boolean {
  const text = `${item.q} ${item.a}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}

/** The profile card's avatar letter. */
export function initialOf(name: string | null): string {
  return (name ?? '').trim().charAt(0).toUpperCase();
}
