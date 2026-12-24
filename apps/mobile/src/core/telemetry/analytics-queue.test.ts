/**
 * Analytics events that wait for the network (events.md §3; consents.md §7), on the real PostHog
 * library: other tests replace it, and what it does with its queue is the point here.
 */
import { createMMKV } from 'react-native-mmkv';

import { startAnalytics, stopAnalytics, track } from './analytics';

jest.unmock('posthog-react-native');

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const MINUTE = 60_000;
const realFetch = globalThis.fetch;
// Hermes has no CompressionStream, so on a phone the library sends plain JSON.
const { CompressionStream } = globalThis as { CompressionStream?: unknown };

let online: boolean;
let requests: number;
let received: { event: string; distinct_id: string; properties: Record<string, unknown> }[];
const names = () => received.map((e) => e.event);
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const kept = () => {
  const store = createMMKV({ id: 'paisaroll.analytics' });
  return store.getAllKeys().map((key) => store.getString(key));
};

beforeEach(() => {
  jest.useFakeTimers();
  delete (globalThis as { CompressionStream?: unknown }).CompressionStream;
  jest.spyOn(console, 'error').mockImplementation(() => undefined); // the library's, when offline
  online = true;
  requests = 0;
  received = [];
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    requests++;
    if (!online) throw new TypeError('Network request failed');
    received.push(...JSON.parse(init.body).batch);
    return new Response('{}', { status: 200 });
  }) as never;
});
afterEach(async () => {
  await stopAnalytics({ withdrawn: true });
  await pass(5 * MINUTE);
  Object.assign(globalThis, { fetch: realFetch, CompressionStream });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const addSpend = () =>
  track('entry_added', { type: 'spend', category: 'food', amount_band: '1k_4k', offline: true });

describe('offline', () => {
  it('events wait, and are sent once the phone is online', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    addSpend();
    await pass(MINUTE);
    expect(requests).toBeGreaterThan(0);
    expect(received).toEqual([]);

    online = true;
    track('screen_viewed', { screen_id: 'P-Home' });
    await pass(MINUTE);
    expect(names()).toEqual(['entry_added', 'screen_viewed']);
  });

  it('they survive the app being closed, and keep the time they happened', async () => {
    const at = Date.now();
    startAnalytics(USER, 'phc_test');
    online = false;
    track('screen_viewed', { screen_id: 'P-Home' });
    await pass(500);
    jest.clearAllTimers(); // the OS kills the app
    jest.setSystemTime(at + 60 * MINUTE);

    online = true;
    startAnalytics(USER, 'phc_test');
    addSpend();
    await pass(MINUTE);
    expect(names()).toEqual(['screen_viewed', 'entry_added']);
    expect(received[0]!.properties.client_ts).toBe(
      new Date(at + 330 * MINUTE).toISOString().replace('Z', '+05:30'),
    );
  });

  it('hold the account’s id and codes, and nothing else about the person', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    addSpend();
    await pass(500);
    const waiting = kept().join();
    expect(waiting).toContain('entry_added');
    online = true;
    await pass(MINUTE);
    track('screen_viewed', { screen_id: 'P-Home' });
    await pass(MINUTE);
    const [event] = received;
    expect(event!.distinct_id).toBe(USER);
    expect(Object.keys(event!.properties).sort()).toMatchInlineSnapshot(`
      [
        "$app_version",
        "$device_type",
        "$geoip_disable",
        "$is_identified",
        "$lib",
        "$lib_version",
        "$locale",
        "$os_name",
        "$process_person_profile",
        "$recording_status",
        "$screen_height",
        "$screen_width",
        "$session_id",
        "$timezone",
        "amount_band",
        "app_version",
        "build_channel",
        "category",
        "client_ts",
        "event_version",
        "locale",
        "offline",
        "os_version",
        "platform",
        "type",
      ]
    `);
  });
});

describe('without consent', () => {
  it('nothing is kept or sent before it', async () => {
    online = false;
    addSpend();
    await pass(MINUTE);
    online = true;
    startAnalytics(USER, 'phc_test');
    track('screen_viewed', { screen_id: 'P-Home' });
    await pass(MINUTE);
    expect(names()).toEqual(['screen_viewed']);
  });

  it('after a withdrawal, what was waiting is never sent', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    addSpend();
    await pass(1_000);
    await stopAnalytics({ withdrawn: true });
    online = true;
    await pass(10 * MINUTE);
    expect(received).toEqual([]);
  });

  it('nor is a batch that was being retried', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    addSpend();
    while (requests === 0) await pass(500);
    await stopAnalytics({ withdrawn: true });
    online = true;
    await pass(10 * MINUTE);
    expect(received).toEqual([]);
  });

  it('nor does any of it stay on the phone', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    addSpend();
    await pass(1_000);
    await stopAnalytics({ withdrawn: true });
    await pass(10 * MINUTE);
    expect(kept()).toEqual([]);
  });

  it('allowing it again sends only what came after', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    addSpend();
    await pass(1_000);
    await stopAnalytics({ withdrawn: true });
    online = true;
    startAnalytics(USER, 'phc_test');
    track('screen_viewed', { screen_id: 'P-Home' });
    await pass(10 * MINUTE);
    expect(names()).toEqual(['screen_viewed']);
  });
});
