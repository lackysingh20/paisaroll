/** Tapping a notification opens its link (notifications.md G8; the push carries `data.url`). */
import { act, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createSecureTokenStore, type components } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { useSession as mockUseSession, type Session } from '@/core/session/SessionProvider';
import { resetLaunchForTests } from '@/features/home/launch';
import { markIntroSeen } from '@/features/intro/model/introSeen';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { resetEntriesOutboxForTests } from '@/features/spends/testing/memory-outbox';

jest.unmock('./notification-responses');
jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('@/features/spends/testing/memory-outbox')>(
      '@/features/spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
type MockListener = (tapped: unknown) => void;
// The phone's side of expo-notifications: the last tap (kept natively until cleared) and listeners.
jest.mock('expo-notifications', () => {
  const { useEffect, useState } = jest.requireActual<typeof import('react')>('react');
  let last: unknown = null;
  const listeners = new Set<MockListener>();
  return {
    addNotificationResponseReceivedListener: (l: MockListener) => {
      listeners.add(l);
      return { remove: () => void listeners.delete(l) };
    },
    useLastNotificationResponse: () => {
      const [value, setValue] = useState<unknown>(undefined);
      useEffect(() => {
        setValue(last);
        listeners.add(setValue);
        return () => void listeners.delete(setValue);
      }, []);
      return value;
    },
    clearLastNotificationResponse: jest.fn(() => {
      last = null;
    }),
    testing: {
      set: (r: unknown) => {
        last = r;
      },
      last: () => last,
      emit: (r: unknown) => {
        last = r;
        [...listeners].forEach((l) => l(r));
      },
    },
  };
});
const { testing } = Notifications as unknown as {
  testing: { set(r: unknown): void; last(): unknown; emit(r: unknown): void };
};

let mockSession: Session;
jest.mock('@/core/telemetry/screens', () => {
  const actual = jest.requireActual<typeof import('@/core/telemetry/screens')>(
    '@/core/telemetry/screens',
  );
  // The root layout calls this inside the providers: a place to read the session from.
  return {
    ...actual,
    useScreenViews: () => {
      mockSession = mockUseSession();
    },
  };
});

const APP = './src/app';
const ASHA = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const RAVI = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e90';
const NOW = Date.UTC(2026, 11, 10, 6, 0);
const TOKENS: components['schemas']['TokenPair'] = {
  accessToken: 'test-access',
  accessTokenExpiresInSeconds: 900,
  refreshToken: 'test-refresh',
  refreshTokenExpiresInSeconds: 86_400,
};

let sent = 0;
const tap = (url: unknown, kind: unknown = 'N12') => ({
  actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
  notification: {
    date: NOW,
    request: { identifier: `push-${++sent}`, content: { data: { url, kind, variant: 'v1' } } },
  },
});
const tapWhileOpen = (r: unknown) => act(async () => testing.emit(r));
const signedInAs = (userId: string) =>
  createSecureTokenStore().save({
    accessToken: 'test-access',
    accessExpiresAt: NOW + 3_600_000,
    refreshToken: 'test-refresh',
    userId,
  });
const settle = () => act(async () => jest.advanceTimersByTime(500));

let warn: jest.SpyInstance;
const ownWarnings = () =>
  warn.mock.calls.filter(([m]) => String(m).startsWith('notification_link'));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  resetLaunchForTests();
  resetMemoryCacheForTests();
  resetEntriesOutboxForTests();
  markIntroSeen();
  testing.set(null);
  (platformFetch as jest.Mock).mockImplementation(async () => new Response(null, { status: 404 }));
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  warn.mockRestore();
  jest.useRealTimers();
  await createSecureTokenStore().clear();
});

it('cold start: the tap that launched the app opens its link, over Home', async () => {
  await signedInAs(ASHA);
  testing.set(tap('paisaroll://rewards'));
  await renderRouter(APP, { initialUrl: '/' });
  await waitFor(() => expect(screen).toHavePathname('/rewards'));
  // Taken: a reload of the app doesn't open it again.
  expect(testing.last()).toBeNull();
  await act(async () => router.back());
  await settle();
  expect(screen).toHavePathname('/');
});

it('warm: each tap opens its link once', async () => {
  await signedInAs(ASHA);
  await renderRouter(APP, { initialUrl: '/' });
  await screen.findByTestId('home-greeting');
  await tapWhileOpen(tap('paisaroll://invite'));
  await waitFor(() => expect(screen).toHavePathname('/invite'));
  await act(async () => router.back());
  await settle();
  expect(screen).toHavePathname('/');
  await tapWhileOpen(tap('paisaroll://monthly-read/2026-11-01', 'N11'));
  await waitFor(() => expect(screen).toHavePathname('/monthly-read'));
});

it('waits for the session to load', async () => {
  await signedInAs(ASHA);
  testing.set(tap('paisaroll://rewards'));
  let load = () => {};
  const SecureStore = jest.requireMock<{ getItemAsync: jest.Mock }>('expo-secure-store');
  const read = SecureStore.getItemAsync.getMockImplementation()!;
  const held = new Promise<void>((go) => (load = go));
  SecureStore.getItemAsync.mockImplementation(async (k: string) => {
    await held;
    return read(k);
  });
  try {
    await renderRouter(APP, { initialUrl: '/' });
    await settle();
    expect(mockSession.status).toBe('loading');
    expect(screen).toHavePathname('/');
    await act(async () => load());
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
  } finally {
    SecureStore.getItemAsync.mockImplementation(read);
  }
});

describe('a tap before sign-in', () => {
  /** Asha used this phone, and her session ended. */
  async function signedOutAfterAsha() {
    await signedInAs(ASHA);
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await act(async () => mockSession.signOut());
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  }

  /** As P-OTP does: signed in while still on it, then Home. */
  async function signInThroughOtp(userId: string) {
    await act(async () => router.push('/phone'));
    await act(async () => mockSession.signIn(TOKENS, userId));
    await settle();
    expect(screen).toHavePathname('/phone');
    await act(async () => router.replace('/'));
    await settle();
  }

  it('waits, then opens once the same account is signed in and past the sign-in screens', async () => {
    await signedOutAfterAsha();
    await tapWhileOpen(tap('paisaroll://rewards'));
    await settle();
    expect(screen).toHavePathname('/welcome');
    await signInThroughOtp(ASHA);
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
  });

  it('a link already opened does not open again after signing out and back in', async () => {
    await signedInAs(ASHA);
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByTestId('home-greeting');
    await tapWhileOpen(tap('paisaroll://rewards'));
    await waitFor(() => expect(screen).toHavePathname('/rewards'));
    await act(async () => mockSession.signOut());
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    await signInThroughOtp(ASHA);
    expect(screen).toHavePathname('/');
  });

  it('is dropped when another account signs in', async () => {
    await signedOutAfterAsha();
    await tapWhileOpen(tap('paisaroll://rewards'));
    await signInThroughOtp(RAVI);
    expect(screen).toHavePathname('/');
    expect(testing.last()).toBeNull();
  });

  it('is dropped when no account was ever signed in on this phone', async () => {
    testing.set(tap('paisaroll://rewards'));
    await renderRouter(APP, { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    await signInThroughOtp(ASHA);
    expect(screen).toHavePathname('/');
  });
});

it.each([
  ['https://example.com/x', 'N12', 'N12'],
  ['PaisaRoll.evil://home', 'N12', 'N12'],
  [undefined, undefined, 'unknown'],
])('ignores %s, logging the kind only', async (url, kind, logged) => {
  await signedInAs(ASHA);
  await renderRouter(APP, { initialUrl: '/' });
  await screen.findByTestId('home-greeting');
  await tapWhileOpen(tap(url, kind === undefined ? null : kind));
  await settle();
  expect(screen).toHavePathname('/');
  expect(ownWarnings()).toEqual([['notification_link_ignored', logged]]);
});

it('never leaves the app, whatever follows the scheme', async () => {
  const openURL = jest.spyOn(
    jest.requireMock<{ openURL: (u: string) => Promise<true> }>('expo-linking'),
    'openURL',
  );
  await signedInAs(ASHA);
  await renderRouter(APP, { initialUrl: '/' });
  await screen.findByTestId('home-greeting');
  await tapWhileOpen(tap('paisaroll:////example.com/x'));
  await settle();
  expect(openURL).not.toHaveBeenCalled();
});
