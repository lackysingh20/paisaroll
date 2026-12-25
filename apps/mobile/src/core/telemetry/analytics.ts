import * as Application from 'expo-application';
import type PostHog from 'posthog-react-native';
import { Platform } from 'react-native';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import {
  CLIENT_EVENTS,
  type ClientEvent,
  type ClientEventValues,
  type EventProperty,
} from './events';

/** PostHog Cloud EU (ADR 0011). */
export const POSTHOG_HOST = 'https://eu.i.posthog.com';

type Code = string;
type PropertyValue = Code | Code[] | number | boolean | null;
/** A property events.md gives values for takes only those (owner decision E28); others stay open. */
type ValueOf<E extends ClientEvent, P> = E extends keyof ClientEventValues
  ? P extends keyof ClientEventValues[E]
    ? ClientEventValues[E][P] | null
    : PropertyValue
  : PropertyValue;
export type EventProperties<E extends ClientEvent> = Partial<{
  [P in EventProperty<E>]: ValueOf<E, P>;
}>;

/** The common properties features set (events.md §2); WS3 adds platform, version and the rest. */
export interface CommonProperties {
  screen_id?: string;
  theme?: 'light' | 'dark';
  plan_tier?: 'free' | 'plus';
  has_quiz?: boolean;
  identity?: 'none' | 'rookie' | 'grinder' | 'strategist' | 'money_master' | 'high_roller';
  provisional?: boolean;
  cycle_day?: number | null;
  online?: boolean;
}

let client: PostHog | null = null;
/** The running client's: once closed, it writes nothing more to the phone. */
let clientStorage = { closed: false };
/**
 * What happened while the app was still finding out who is signed in and what they answered, in
 * memory only. Without it the first screen after launch would never be counted: it shows before
 * analytics can start. Null once that is known.
 */
let held: { event: string; properties: Record<string, PropertyValue> }[] | null = null;
let storage: MMKV | undefined;
let common: CommonProperties = {};

const store = () => (storage ??= createMMKV({ id: 'paisaroll.analytics' }));

/** Device time with the IST offset (events.md §2 `client_ts`). */
function istTimestamp(now = Date.now()): string {
  return new Date(now + 330 * 60_000).toISOString().replace('Z', '+05:30');
}

function baseProperties() {
  const os = Platform.OS === 'android' ? Platform.constants.Release : String(Platform.Version);
  return {
    platform: Platform.OS,
    app_version: Application.nativeApplicationVersion,
    build_channel: __DEV__
      ? 'development'
      : process.env.EXPO_PUBLIC_APP_ENV === 'prod'
        ? 'production'
        : 'preview',
    os_version: String(os).split('.')[0] ?? '',
    locale: 'en-IN',
  };
}

/** A code, band or screen id: no spaces (free text), no `@` (email), no long digit runs (phone). */
const CODE = /^[A-Za-z0-9_.:-]{0,64}$/;
const isCode = (value: string) => CODE.test(value) && !/\d{7,}/.test(value);
/** Money is sent only as a band (events.md §3 rule 2). */
const MONEY = /amount|paise|salary|balance|income|price|rent|emi|premium/;

class AnalyticsGuardError extends Error {
  constructor(event: string, problem: string) {
    super(`analytics: ${event} ${problem} (docs/product/events.md §3)`);
  }
}

function checked(event: string, properties: Record<string, PropertyValue>) {
  const allowed: readonly string[] | undefined = CLIENT_EVENTS[event as ClientEvent];
  if (!allowed) throw new AnalyticsGuardError(event, 'is not in the catalogue');
  for (const [name, value] of Object.entries(properties)) {
    if (!allowed.includes(name)) throw new AnalyticsGuardError(event, `has no property ${name}`);
    const ok =
      value === null ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value) && !MONEY.test(name)) ||
      (typeof value === 'string' && isCode(value)) ||
      (Array.isArray(value) && value.every((v) => typeof v === 'string' && isCode(v)));
    if (!ok) throw new AnalyticsGuardError(event, `${name} is not a code, band or count`);
  }
  return properties;
}

/**
 * Starts PostHog for a signed-in user who allowed analytics (events.md §3.5; owner, 2026-12-10,
 * Q2). The user UUID is the only identity from the first event: no anonymous or install id. Off
 * without a project key (local builds, tests). PostHog's code is loaded here, not at launch: it is a
 * tenth of what the app would load before its first screen (docs/qa/start-time.md).
 */
export function startAnalytics(userId: string, apiKey = process.env.EXPO_PUBLIC_POSTHOG_KEY) {
  if (!apiKey) return false;
  const kept = (clientStorage = { closed: false });
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when it is used
  const lib = require('posthog-react-native') as typeof import('posthog-react-native');
  client = new lib.default(apiKey, {
    host: POSTHOG_HOST,
    bootstrap: { distinctId: userId, isIdentifiedId: true },
    personProfiles: 'identified_only',
    customStorage: {
      getItem: (key) => store().getString(key) ?? null,
      setItem: (key, value) => {
        if (!kept.closed) store().set(key, value);
      },
    },
    // Only the events we send: no autocapture, lifecycle events, replay, surveys or error capture.
    captureAppLifecycleEvents: false,
    enableSessionReplay: false,
    disableSurveys: true,
    errorTracking: { autocapture: false },
    // Flags come from our /config (ADR 0011); no IP-based location.
    preloadFeatureFlags: false,
    disableRemoteFeatureFlags: true,
    disableRemoteConfig: true,
    disableGeoip: true,
    setDefaultPersonProperties: false,
  });
  for (const { event, properties } of held ?? []) client.capture(event, properties);
  held = null;
  return true;
}

/** Deletes everything analytics keeps on this phone. */
export function forgetAnalytics() {
  store().clearAll();
}

/** The app is starting: events wait for `startAnalytics` to send them or `dropHeldEvents`. */
export function holdEvents() {
  held = [];
}

/** Nobody is signed in, or they didn't allow analytics: what waited is forgotten, never sent. */
export function dropHeldEvents() {
  held = null;
}

/**
 * Withdrawing analytics opts out at once and drops what is queued (consents.md §7); signing out
 * sends what is queued first, once. Either way the phone keeps no event and no id from this moment:
 * offline, that last send takes seconds to give up, and the app may be closed before it does.
 */
export async function stopAnalytics({ withdrawn }: { withdrawn: boolean }) {
  const current = client;
  client = null;
  common = {};
  if (!current) return;
  // The library works from memory from here; it would write its queue back after the clear.
  clientStorage.closed = true;
  forgetAnalytics();
  if (withdrawn) current.optOut();
  else await current.flush().catch(() => undefined);
  // `optOut` only refuses new events. The library still sends the ones waiting, retries a failed
  // batch, and `reset` keeps them, so its way out is closed too.
  current.fetch = () => Promise.reject(new Error('analytics stopped'));
  current.reset();
}

/** Sets common properties sent with every later event (events.md §2). */
export function setCommonProperties(properties: CommonProperties) {
  common = { ...common, ...properties };
}

/**
 * Sends a catalogue event, if analytics is on. A property that could hold personal data or an
 * exact amount throws in development and drops the event in release (events.md §3 rule 1).
 */
export function track<E extends ClientEvent>(event: E, properties: EventProperties<E> = {}) {
  if (!client && !held) return;
  let safe: Record<string, PropertyValue>;
  try {
    safe = checked(event, properties as Record<string, PropertyValue>);
  } catch (error) {
    if (__DEV__) throw error;
    return;
  }
  const all = {
    ...baseProperties(),
    ...common,
    ...safe,
    event_version: 1,
    client_ts: istTimestamp(),
  };
  if (client) client.capture(event, all);
  else held?.push({ event, properties: all });
}
