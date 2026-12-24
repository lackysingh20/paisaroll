/**
 * What a sign-out leaves of analytics on the phone: nothing, offline too (events.md §3 rule 5).
 * On the real PostHog library, because it writes its storage back a moment after it is cleared.
 */
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import type { StoredSession } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { ConfigProvider } from '@/core/config';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';

import { startAnalytics, stopAnalytics, track } from './analytics';
import { TelemetryProvider } from './TelemetryProvider';

jest.unmock('posthog-react-native');
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const NEXT_USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8eaa';
const MINUTE = 60_000;
const realFetch = globalThis.fetch;
// Hermes has no CompressionStream, so on a phone the library sends plain JSON.
const { CompressionStream } = globalThis as { CompressionStream?: unknown };

let online: boolean;
let received: { event: string; distinct_id: string }[];
const sent = () => received.map((e) => `${e.event} ${e.distinct_id}`);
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
  received = [];
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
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

const viewHome = () => track('screen_viewed', { screen_id: 'P-Home' });

describe('signing out offline', () => {
  it('leaves no event and no id on the phone, then or later', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    viewHome();
    await pass(1_000);
    expect(kept().join()).toContain(USER);

    void stopAnalytics({ withdrawn: false });
    await pass(10 * MINUTE);
    expect(kept()).toEqual([]);
  });

  it('leaves nothing even if the app is closed while the last events are being sent', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    viewHome();
    await pass(1_000);

    void stopAnalytics({ withdrawn: false });
    expect(kept()).toEqual([]);
    await pass(200); // longer than the library waits before it writes
    expect(kept()).toEqual([]);
  });

  it('drops an event the library had not written to the phone yet', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    viewHome();
    void stopAnalytics({ withdrawn: false });
    await pass(10 * MINUTE);
    expect(kept()).toEqual([]);
  });

  it('what could not be sent is not sent later', async () => {
    startAnalytics(USER, 'phc_test');
    online = false;
    viewHome();
    void stopAnalytics({ withdrawn: false });
    await pass(5 * MINUTE);
    online = true;
    await pass(10 * MINUTE);
    expect(sent()).toEqual([]);
  });
});

it('signing out online still sends what was waiting', async () => {
  startAnalytics(USER, 'phc_test');
  viewHome();
  void stopAnalytics({ withdrawn: false });
  await pass(MINUTE);
  expect(sent()).toEqual([`screen_viewed ${USER}`]);
  expect(kept()).toEqual([]);
});

it('the next person’s events are kept while the last person’s sign-out finishes', async () => {
  startAnalytics(USER, 'phc_test');
  online = false;
  viewHome();
  void stopAnalytics({ withdrawn: false });
  startAnalytics(NEXT_USER, 'phc_test');
  viewHome();
  await pass(5 * MINUTE);
  expect(kept().join()).toContain(NEXT_USER);
  expect(kept().join()).not.toContain(USER);
  online = true;
  viewHome();
  await pass(5 * MINUTE);
  expect(sent()).toEqual([`screen_viewed ${NEXT_USER}`, `screen_viewed ${NEXT_USER}`]);
});

describe('in the app', () => {
  let session: Session;
  function Probe() {
    const current = useSession();
    useEffect(() => {
      session = current;
    });
    return <Text>{current.status}</Text>;
  }
  async function open(stored: StoredSession | null) {
    let current = stored;
    const store = {
      load: async () => current,
      save: async (next: StoredSession) => void (current = next),
      clear: async () => void (current = null),
    };
    await render(
      <SessionProvider store={store}>
        <ConfigProvider>
          <TelemetryProvider>
            <Probe />
          </TelemetryProvider>
        </ConfigProvider>
      </SessionProvider>,
    );
  }
  const signedIn = (): StoredSession => ({
    accessToken: 'access-1',
    accessExpiresAt: Date.now() + 60 * MINUTE,
    refreshToken: 'refresh-1',
    userId: USER,
  });

  beforeEach(() => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
    online = false;
    (platformFetch as jest.Mock).mockRejectedValue(new TypeError('Network request failed'));
    createMMKV({ id: 'paisaroll.telemetry' }).set('consent.analytics', `${USER}:granted`);
  });
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  });

  it('an offline sign-out leaves no event and no analytics id', async () => {
    await open(signedIn());
    await waitFor(() => expect(screen.getByText('signedIn')).toBeOnTheScreen());
    await act(async () => {
      viewHome();
      await pass(1_000);
    });
    expect(kept().join()).toContain(USER);
    await act(() => session.signOut());
    await act(() => pass(10 * MINUTE));
    expect(screen.getByText('signedOut')).toBeOnTheScreen();
    expect(kept()).toEqual([]);
  });

  it('a launch with nobody signed in clears what an earlier version left behind', async () => {
    createMMKV({ id: 'paisaroll.analytics' }).set('.posthog-rn.json', `{"content":"${USER}"}`);
    await open(null);
    await waitFor(() => expect(screen.getByText('signedOut')).toBeOnTheScreen());
    expect(kept()).toEqual([]);
  });
});
