/**
 * Anonymous pre-sign-up step counters (events.md §3 rule 5; consents.md §10 option A, PROPOSED pending
 * legal sign-off). Only the step name and the IST date go to our own API: no user, device or install
 * id, no properties. Nothing goes to PostHog before sign-up. Fire and forget: a lost count never
 * blocks or slows the user, so there is no retry and no queue.
 */
import type { ApiClient, components } from '@/core/api';

export type FunnelStep = components['schemas']['FunnelStep'];

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** The calendar date in Asia/Kolkata (UTC+5:30, no daylight saving), as YYYY-MM-DD. */
export function istDate(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function countFunnelStep(api: ApiClient, step: FunnelStep, now: Date = new Date()): void {
  api.POST('/metrics/funnel', { body: { step, day: istDate(now) } }).catch(() => undefined);
}
