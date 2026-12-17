/** Every time the api reads comes from a Clock, so tests can move time precisely. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** The real clock moved ahead by whole days: the test clock (TEST_CLOCK_OFFSET_DAYS, env.ts). */
export function offsetClock(days: number): Clock {
  return { now: () => new Date(Date.now() + days * DAY_MS) };
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC instant of midnight in Asia/Kolkata at the start of the IST day containing `at`. */
export function istDayStart(at: Date): Date {
  const shifted = at.getTime() + IST_OFFSET_MS;
  return new Date(shifted - (shifted % DAY_MS) - IST_OFFSET_MS);
}

/** The IST calendar date containing `at`, as YYYY-MM-DD (the contracts' IsoDate). */
export function istDate(at: Date): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start of the fixed window of `windowMs` containing `at` (windows aligned to the Unix epoch). */
export function windowStart(at: Date, windowMs: number): Date {
  return new Date(at.getTime() - (at.getTime() % windowMs));
}

export function addMs(at: Date, ms: number): Date {
  return new Date(at.getTime() + ms);
}

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export { DAY_MS };
