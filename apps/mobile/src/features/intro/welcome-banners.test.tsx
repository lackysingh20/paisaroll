import { act, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@paisaroll/ui';
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { StoredSession, TokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';

import { welcomeBanner } from './model/welcomeBanner';
import { WelcomeScreen } from './WelcomeScreen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
// The test renderer has no native tags: pass the instance through, to see which view gets focus.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (ref: unknown) => ref,
}));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const NOW = Date.parse('2027-01-01T10:00:00+05:30');

// An access token about to expire, so ensureFresh() goes to /auth/refresh.
function memoryStore(): TokenStore {
  let current: StoredSession | null = {
    accessToken: 'access-1',
    accessExpiresAt: NOW + 1_000,
    refreshToken: 'refresh-1',
    userId: USER,
  };
  return {
    load: async () => current,
    save: async (next) => void (current = next),
    clear: async () => void (current = null),
  };
}

let session: Session;
function Keep() {
  const current = useSession();
  useEffect(() => {
    session = current;
  }, [current]);
  return null;
}

async function renderWelcome() {
  await render(
    <ThemeProvider scheme="light">
      <SessionProvider store={memoryStore()}>
        <Keep />
        <WelcomeScreen />
      </SessionProvider>
    </ThemeProvider>,
  );
  await waitFor(() => expect(session.status).toBe('signedIn'));
}

/** The accessibility label of the view that last got screen-reader focus. */
function focusedLabel(): string | undefined {
  const target = focus.mock.lastCall?.[0] as
    { props?: { accessibilityLabel?: string } } | undefined;
  return target?.props?.accessibilityLabel;
}

/** The server refuses the refresh with `code`, as after another phone signs in (auth-sessions §5). */
async function serverSignsOut(code: string, reason?: string) {
  const error = { code, message: 'no', requestId: 'r1', ...(reason ? { reason } : {}) };
  (platformFetch as jest.Mock).mockResolvedValue(
    new Response(JSON.stringify({ error }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  await act(async () => {
    await session.ensureFresh();
  });
  expect(session.status).toBe('signedOut');
}

let focus: jest.SpyInstance;
beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  focus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => {});
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 204 }));
});
afterEach(() => jest.restoreAllMocks());

describe('P-Welcome banner variants (PRD §4.2; journeys J11 B, D)', () => {
  it('after another phone signs in, says so', async () => {
    await renderWelcome();
    expect(screen.queryByTestId('welcome-elsewhere-banner')).toBeNull();
    await serverSignsOut('session_revoked', 'signed_in_elsewhere');
    expect(screen.getByTestId('welcome-elsewhere-banner')).toBeOnTheScreen();
    expect(screen.getByText('You logged in on another phone.')).toBeOnTheScreen();
    expect(screen.queryByTestId('welcome-logged-out-banner')).toBeNull();
  });

  it('after the session ends for any other server reason, says you have been logged out', async () => {
    await renderWelcome();
    await serverSignsOut('refresh_invalid');
    expect(screen.getByTestId('welcome-logged-out-banner')).toBeOnTheScreen();
    expect(screen.getByText("You've been logged out. Log in to carry on.")).toBeOnTheScreen();
    expect(screen.queryByTestId('welcome-elsewhere-banner')).toBeNull();
  });

  it('shows no banner after signing out on this phone', async () => {
    await renderWelcome();
    await act(() => session.signOut());
    expect(screen.queryByTestId('welcome-elsewhere-banner')).toBeNull();
    expect(screen.queryByTestId('welcome-logged-out-banner')).toBeNull();
    expect(screen.queryByTestId('welcome-deleted-banner')).toBeNull();
  });
});

describe('P-Welcome moves screen-reader focus to a banner when it shows (accessibility.md §3.4)', () => {
  it('focuses the promise heading when there is no banner', async () => {
    await renderWelcome();
    expect(focusedLabel()).toBe('Your salary, planned. Every month.');
  });

  it.each([
    ['session_revoked', 'signed_in_elsewhere', 'You logged in on another phone.'],
    ['refresh_invalid', undefined, "You've been logged out. Log in to carry on."],
  ])('focuses the banner after %s', async (code, reason, text) => {
    await renderWelcome();
    focus.mockClear();
    await serverSignsOut(code, reason);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focusedLabel()).toBe(text);
  });

  it('focuses the deleted banner', async () => {
    await renderWelcome();
    focus.mockClear();
    await act(() => session.signOutDeletedAccount('2027-01-30T00:00:00+05:30'));
    expect(focusedLabel()).toBe(
      'Your account will be deleted on 30 Jan. Sign in before then to keep it.',
    );
  });

  it('with no banner, focus stays on the promise heading only', async () => {
    await renderWelcome();
    const calls = focus.mock.calls.length;
    await act(() => session.signOut());
    expect(focus.mock.calls.length).toBe(calls);
  });
});

describe('P-Welcome picks "another phone" from the server reason (journeys J11 D, E)', () => {
  it('a 401 with reason signed_in_elsewhere says you logged in on another phone', async () => {
    await renderWelcome();
    await serverSignsOut('session_revoked', 'signed_in_elsewhere');
    expect(screen.getByTestId('welcome-elsewhere-banner')).toBeOnTheScreen();
    expect(screen.getByText('You logged in on another phone.')).toBeOnTheScreen();
    expect(screen.queryByTestId('welcome-logged-out-banner')).toBeNull();
  });

  it('a session_revoked 401 without a reason says you have been logged out', async () => {
    await renderWelcome();
    await serverSignsOut('session_revoked');
    expect(screen.getByTestId('welcome-logged-out-banner')).toBeOnTheScreen();
    expect(screen.getByText("You've been logged out. Log in to carry on.")).toBeOnTheScreen();
    expect(screen.queryByTestId('welcome-elsewhere-banner')).toBeNull();
  });

  it.each([
    ['refresh_reused', undefined],
    ['session_revoked', 'refresh_reused'],
  ])('reuse detection (%s, reason %s) says you have been logged out', async (code, reason) => {
    await renderWelcome();
    focus.mockClear();
    await serverSignsOut(code, reason);
    expect(screen.getByTestId('welcome-logged-out-banner')).toBeOnTheScreen();
    expect(screen.queryByTestId('welcome-elsewhere-banner')).toBeNull();
    expect(focusedLabel()).toBe("You've been logged out. Log in to carry on.");
  });
});

describe('welcomeBanner', () => {
  it('maps the sign-out reason to a variant', () => {
    expect(welcomeBanner(null, null)).toBeNull();
    expect(welcomeBanner('user', null)).toBeNull();
    expect(welcomeBanner('session_revoked', null, 'signed_in_elsewhere')).toBe('elsewhere');
    expect(welcomeBanner('refresh_invalid', null)).toBe('loggedOut');
    expect(welcomeBanner('refresh_reused', null)).toBe('loggedOut');
    expect(welcomeBanner('http_401', null)).toBe('loggedOut');
    expect(welcomeBanner('account_deleted', '2027-01-30T00:00:00+05:30')).toBe('deleted');
    expect(welcomeBanner('account_deleted', null)).toBeNull();
  });
});
