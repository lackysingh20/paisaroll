import * as Sentry from '@sentry/react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import type { components, StoredSession, TokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { ConfigProvider } from '@/core/config';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';

import { track } from './analytics';
import { TelemetryProvider, useTelemetry, type Telemetry } from './TelemetryProvider';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), setUser: jest.fn() }));
jest.mock('posthog-react-native', () => {
  const instances: unknown[] = [];
  const PostHogFake = jest.fn().mockImplementation(function (this: object, apiKey, options) {
    Object.assign(this, {
      options,
      capture: jest.fn(),
      optOut: jest.fn(),
      reset: jest.fn(),
      flush: jest.fn(async () => undefined),
    });
    instances.push(this);
  });
  return { __esModule: true, default: PostHogFake, instances };
});

interface Fake {
  capture: jest.Mock;
  options: { bootstrap: { distinctId: string } };
  optOut: jest.Mock;
  reset: jest.Mock;
  flush: jest.Mock;
}
const instances = (jest.requireMock('posthog-react-native') as { instances: Fake[] }).instances;

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
type Consent = components['schemas']['Consent'];

const session = (): StoredSession => ({
  accessToken: 'access-1',
  accessExpiresAt: Date.now() + 3_600_000,
  refreshToken: 'refresh-1',
  userId: USER,
});

function memoryStore(initial: StoredSession | null): TokenStore {
  let current = initial;
  return {
    load: async () => current,
    save: async (next) => void (current = next),
    clear: async () => void (current = null),
  };
}

interface Call {
  method: string;
  path: string;
  auth: string | null;
  body: unknown;
}

function server(analytics: Consent['status'] | null) {
  const calls: Call[] = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    const text = req.method === 'GET' ? '' : await req.text();
    calls.push({
      method: req.method,
      path,
      auth: req.headers.get('Authorization'),
      body: text ? JSON.parse(text) : null,
    });
    if (path === '/config') {
      return Response.json({
        configVersion: 1,
        flags: { plusEnabled: false, partnerProductsEnabled: false },
        minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
        values: { 'consent.analytics.version': '1.0' },
      });
    }
    if (path === '/consents') {
      const consents: Consent[] = analytics
        ? [
            {
              type: 'analytics',
              status: analytics,
              documentVersion: '1.0',
              updatedAt: '2026-12-05T18:30:00+05:30',
            },
          ]
        : [];
      return Response.json({ consents });
    }
    if (path === '/consents/analytics') {
      const body = JSON.parse(text) as { status: Consent['status'] };
      return Response.json({
        type: 'analytics',
        status: body.status,
        documentVersion: '1.0',
        updatedAt: '2026-12-05T18:30:00+05:30',
      });
    }
    return new Response(null, { status: 204 });
  });
  return calls;
}

let telemetry: Telemetry;
let current: Session;
function Probe() {
  const t = useTelemetry();
  const s = useSession();
  useEffect(() => {
    telemetry = t;
    current = s;
  });
  return <Text>{`${s.status} analytics:${t.analyticsAllowed ? 'on' : 'off'}`}</Text>;
}

async function renderApp(stored: StoredSession | null, first = <Probe />) {
  await render(
    <SessionProvider store={memoryStore(stored)}>
      <ConfigProvider>
        <TelemetryProvider>{first}</TelemetryProvider>
      </ConfigProvider>
    </SessionProvider>,
  );
}

beforeAll(() => {
  process.env.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
});
afterAll(() => {
  delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
});
beforeEach(() => {
  instances.length = 0;
  jest.clearAllMocks();
  // A fresh install: no saved consent answer.
  createMMKV({ id: 'paisaroll.telemetry' }).clearAll();
});

describe('TelemetryProvider', () => {
  it('starts at launch from the answer saved on the phone, before the server replies (offline)', async () => {
    createMMKV({ id: 'paisaroll.telemetry' }).set('consent.analytics', `${USER}:granted`);
    (platformFetch as jest.Mock).mockImplementation(() => new Promise(() => undefined));
    await renderApp(session());
    await waitFor(() => expect(screen.getByText('signedIn analytics:on')).toBeOnTheScreen());
    expect(instances).toHaveLength(1);
  });

  describe('what happened before the app knew who is signed in', () => {
    /** A screen that says it opened, before analytics can have started. */
    function First() {
      useEffect(() => track('daymap_opened'), []);
      return <Probe />;
    }
    const launch = (stored: StoredSession | null) => renderApp(stored, <First />);

    it('is sent, once, when the saved answer is yes', async () => {
      createMMKV({ id: 'paisaroll.telemetry' }).set('consent.analytics', `${USER}:granted`);
      server('granted');
      await launch(session());
      await waitFor(() => expect(screen.getByText('signedIn analytics:on')).toBeOnTheScreen());
      expect(instances[0]!.capture.mock.calls.map(([name]) => name)).toEqual([
        'daymap_opened',
        'app_opened',
      ]);
    });

    it('is forgotten without that answer, and stays so when they allow it later', async () => {
      const calls = server(null);
      await launch(session());
      await waitFor(() => expect(calls.some((c) => c.path === '/config')).toBe(true));
      expect(instances).toHaveLength(0);
      await act(() => telemetry.setAnalyticsAllowed(true));
      expect(instances).toHaveLength(1);
      expect(instances[0]!.capture).not.toHaveBeenCalled();
    });
  });

  it('names crash reports by the internal user id after sign-in only', async () => {
    server(null);
    await renderApp(session());
    await waitFor(() => expect(Sentry.setUser).toHaveBeenLastCalledWith({ id: USER }));
    await act(() => current.signOut());
    expect(Sentry.setUser).toHaveBeenLastCalledWith({ id: '' });
  });

  it('starts analytics only when the server says the user allowed it', async () => {
    server('granted');
    await renderApp(session());
    await waitFor(() => expect(screen.getByText('signedIn analytics:on')).toBeOnTheScreen());
    expect(instances).toHaveLength(1);
    expect(instances[0]!.options.bootstrap.distinctId).toBe(USER);
  });

  it('never starts analytics without the consent (events.md §7 criterion 3)', async () => {
    const calls = server('withdrawn');
    await renderApp(session());
    await waitFor(() => expect(calls.some((c) => c.path === '/consents')).toBe(true));
    expect(screen.getByText('signedIn analytics:off')).toBeOnTheScreen();
    expect(instances).toHaveLength(0);
  });

  it('allowing records the consent with the notice version, then starts analytics', async () => {
    const calls = server(null);
    await renderApp(session());
    await waitFor(() => expect(calls.some((c) => c.path === '/config')).toBe(true));
    await act(() => telemetry.setAnalyticsAllowed(true));
    expect(calls.find((c) => c.path === '/consents/analytics')).toMatchObject({
      method: 'PUT',
      body: { status: 'granted', documentVersion: '1.0' },
    });
    expect(screen.getByText('signedIn analytics:on')).toBeOnTheScreen();
    expect(instances).toHaveLength(1);
  });

  it('withdrawing opts out at once (consents.md §7)', async () => {
    const calls = server('granted');
    await renderApp(session());
    await waitFor(() => expect(instances).toHaveLength(1));
    await act(() => telemetry.setAnalyticsAllowed(false));
    expect(calls.find((c) => c.path === '/consents/analytics')?.body).toMatchObject({
      status: 'withdrawn',
    });
    expect(instances[0]!.optOut).toHaveBeenCalled();
    expect(instances[0]!.reset).toHaveBeenCalled();
  });

  it('signing out sends what is queued and forgets the identity, without opting out', async () => {
    server('granted');
    await renderApp(session());
    await waitFor(() => expect(instances).toHaveLength(1));
    await act(() => current.signOut());
    await waitFor(() => expect(instances[0]!.reset).toHaveBeenCalled());
    expect(instances[0]!.flush).toHaveBeenCalled();
    expect(instances[0]!.optOut).not.toHaveBeenCalled();
  });

  it('counts pre-sign-up steps anonymously: a name and an IST date only (events.md §7 criterion 4)', async () => {
    const calls = server(null);
    await renderApp(null);
    await waitFor(() => expect(screen.getByText('signedOut analytics:off')).toBeOnTheScreen());
    await act(async () => telemetry.countStep('quiz_started'));
    const counted = await waitFor(() => {
      const call = calls.find((c) => c.path === '/metrics/funnel');
      expect(call).toBeDefined();
      return call!;
    });
    expect(counted.auth).toBeNull();
    expect(counted.body).toEqual({
      step: 'quiz_started',
      day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
  });

  it('does not count steps for a signed-in user (retakes are excluded, events.md §5)', async () => {
    const calls = server(null);
    await renderApp(session());
    await waitFor(() => expect(screen.getByText('signedIn analytics:off')).toBeOnTheScreen());
    await act(async () => telemetry.countStep('quiz_started'));
    expect(calls.some((c) => c.path === '/metrics/funnel')).toBe(false);
  });
});
