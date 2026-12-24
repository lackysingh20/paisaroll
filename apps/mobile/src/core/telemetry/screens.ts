/**
 * Screen views and shown errors (events.md §4.1). A route is reported by its screens.md P-ID,
 * found from the route pattern (never its params, so no ids or codes leave the phone).
 */
import { useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';

import { ApiError } from '@/core/api';

import { setCommonProperties, track, type EventProperties } from './analytics';
import type { ClientEvent } from './events';

/**
 * Route pattern (Expo Router segments, `index` dropped) → P-ID. `null`: not a screen of its own
 * (a redirect, or the quiz, whose steps are in one route and are counted by
 * `quiz_step_completed`; PROPOSED).
 */
export const SCREEN_IDS: Record<string, string | null> = {
  '(tabs)': 'P-Home',
  '(tabs)/spends': 'P-Spends',
  '(tabs)/goals': 'P-Goals',
  '(tabs)/you': 'P-You',
  '(auth)/phone': 'P-Phone',
  '(auth)/otp': 'P-OTP',
  '(auth)/consents': 'P-Consent',
  '(auth)/profile': 'P-Name',
  '(onboarding)/intro': 'P-Intro',
  '(onboarding)/welcome': 'P-Welcome',
  '(flows)/quiz': null,
  '(flows)/reveal': 'P-Reveal',
  '(flows)/level-up': 'P-LevelUp',
  '(flows)/monthly-read': 'P-MonthlyRead',
  '(flows)/check-in': 'P-CheckIn',
  // Notification links that redirect to their screen.
  '(flows)/monthly-read/[cycleId]': null,
  '(flows)/check-in/[weekId]': null,
  home: null,
  add: 'P-AddSheet',
  setup: 'P-Setup',
  'you/salary': 'P-Setup',
  level: 'P-Level',
  plan: 'P-Plan',
  'plan/inputs': 'P-PlanInputs',
  'plan/inputs/[step]': 'P-PlanInputs',
  'entry/new': 'P-Entry',
  'entry/[id]': 'P-Entry',
  voice: 'P-VoiceText',
  balance: 'P-Balance',
  entries: 'P-EntryList',
  cycles: 'P-CyclePicker',
  'statement/upload': 'P-StmtUpload',
  'statement/[id]/pattern': 'P-StmtPattern',
  'statement/[id]/review': 'P-StmtReview',
  bills: 'P-Bills',
  'bills/new': 'P-BillEdit',
  'bills/[id]': 'P-BillEdit',
  'goals/new': 'P-GoalEdit',
  'goals/[id]': 'P-GoalDetail',
  'goals/[id]/edit': 'P-GoalEdit',
  'goals/[id]/deposit': 'P-Deposit',
  'tools/emi': 'P-EMI',
  categories: 'P-CategoryMap',
  'insights/bucket/[bucket]': 'P-Bucket',
  'insights/daymap': 'P-DayMap',
  'insights/grade': 'P-Grade',
  'insights/money-type': 'P-MoneyType',
  'insights/money-type/reveal': 'P-MoneyTypeReveal',
  'share/[kind]': 'P-Share',
  rewards: 'P-Rewards',
  'rewards/history': 'P-CoinHistory',
  'rewards/themes': 'P-Themes',
  'rewards/freeze': 'P-FreezeSheet',
  'rewards/streak': 'P-StreakSheet',
  'rewards/badge/[code]': 'P-BadgeSheet',
  invite: 'P-Referral',
  'you/profile': 'P-ProfileEdit',
  'you/phone': 'P-PhoneChange',
  'you/reminders': 'P-Reminders',
  'you/privacy': 'P-Privacy',
  'you/privacy/export': 'P-Export',
  'you/privacy/delete': 'P-Delete',
  'you/help': 'P-Help',
  'you/help/[faqId]': 'P-FAQ',
  'you/legal': 'P-Legal',
  'you/licences': 'P-Licences',
  'r/[code]': null,
  // Storybook (ADR 0310): a developer tool in Storybook builds only, not a product screen.
  storybook: null,
};

export function routeKey(segments: readonly string[]): string {
  return segments.filter((s) => s !== 'index').join('/');
}

let current: string | null = null;

/**
 * Sends `event` once each time a screen opens, as soon as what it says is known: null until then
 * (events.md §4, "shown" and "opened").
 */
export function useShownEvent<E extends ClientEvent>(
  event: E,
  properties: EventProperties<E> | null,
): void {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || !properties) return;
    sent.current = true;
    track(event, properties);
  });
}

/** Records the screen now shown and returns the one before. */
function enterScreen(id: string): string | null {
  const before = current;
  current = id;
  return before;
}

/** The P-ID on screen now, for events that carry `screen_id`. */
export function currentScreenId(): string | null {
  return current;
}

/** Sends `screen_viewed` each time the focused route changes; mount once, in the root layout. */
export function useScreenViews(): void {
  const key = routeKey(useSegments());
  useEffect(() => {
    const id = SCREEN_IDS[key];
    if (!id || id === current) return;
    const entry = enterScreen(id);
    setCommonProperties({ screen_id: id });
    track('screen_viewed', { screen_id: id, entry });
  }, [key]);
}

/** An API error code (snake_case); anything else, e.g. text from an old server, is `unknown`. */
export function errorCode(code: string): string {
  return /^[a-z][a-z0-9_]{0,63}$/.test(code) ? code : 'unknown';
}

export interface ErrorShown {
  code: string;
  retryable: boolean;
}

/** An offline state drawn as an error: no connection, worth trying again. */
export const NETWORK_ERROR: ErrorShown = { code: 'network', retryable: true };

/**
 * What a caught error says for `error_shown`: the API's code, retryable when trying again can
 * help (no connection, a time-out, too many tries, a server fault). Anything else is `unknown`.
 */
export function errorShownOf(error: unknown): ErrorShown {
  if (!(error instanceof ApiError)) return { code: 'unknown', retryable: false };
  const retryable =
    error.code === 'network' ||
    error.code === 'timeout' ||
    error.status === 429 ||
    error.status >= 500;
  return { code: error.code, retryable };
}

/**
 * Sends `error_shown` when an error state appears, once per code while it stays shown. Pass null
 * when no error is shown.
 */
export function useErrorShown(error: ErrorShown | null): void {
  const code = error ? errorCode(error.code) : null;
  const retryable = error?.retryable ?? false;
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (code === sent.current) return;
    sent.current = code;
    if (code) track('error_shown', { screen_id: current, error_code: code, retryable });
  }, [code, retryable]);
}
