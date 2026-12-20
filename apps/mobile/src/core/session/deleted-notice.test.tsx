import { ThemeProvider } from '@paisaroll/ui';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { StoredSession, TokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { WelcomeScreen } from '@/features/intro/WelcomeScreen';

import { SessionProvider, useSession, type Session } from './SessionProvider';
import { forgetPreviousInstall, resetInstallMarkerForTests } from '@/core/install';

import { SIGNED_OUT_NOTICE_KEY } from './signed-out-notice';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const SCHEDULED = '2027-01-19T00:00:00+05:30';

/** One phone's token storage, kept across "restarts" (a new SessionProvider). */
function phoneStore(signedIn: boolean): TokenStore {
  let current: StoredSession | null = signedIn
    ? {
        accessToken: 'access-1',
        accessExpiresAt: Date.now() + 3_600_000,
        refreshToken: 'refresh-1',
        userId: USER,
      }
    : null;
  return {
    load: async () => current,
    save: async (next) => void (current = next),
    clear: async () => void (current = null),
  };
}

let session: Session;
function Probe() {
  const current = useSession();
  useEffect(() => void (session = current), [current]);
  return (
    <Text>{`${current.status}:${current.signedOutReason ?? '-'}:${current.deletionScheduledFor ?? '-'}`}</Text>
  );
}

async function launch(store: TokenStore, extra: React.ReactNode = null) {
  const view = await render(
    <ThemeProvider scheme="light">
      <SessionProvider store={store}>
        <Probe />
        {extra}
      </SessionProvider>
    </ThemeProvider>,
  );
  await waitFor(() => expect(screen.getByText(/^(signedIn|signedOut):/)).toBeOnTheScreen());
  return view;
}

beforeEach(() => {
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 204 }));
});

// Lane C item 5 (PROPOSED): the account_deleted reason survives an app restart until it was shown.
describe('the account-deleted notice across a restart', () => {
  it('a restart after deletion still knows why and when', async () => {
    const store = phoneStore(true);
    const first = await launch(store);
    await act(() => session.signOutDeletedAccount(SCHEDULED));
    await first.unmount();

    await launch(store);
    expect(screen.getByText(`signedOut:account_deleted:${SCHEDULED}`)).toBeOnTheScreen();
  });

  it('once P-Welcome has shown the banner, the next restart shows nothing', async () => {
    const store = phoneStore(true);
    const first = await launch(store);
    await act(() => session.signOutDeletedAccount(SCHEDULED));
    await first.unmount();

    const second = await launch(store, <WelcomeScreen />);
    expect(await screen.findByTestId('welcome-deleted-banner')).toBeOnTheScreen();
    await waitFor(async () =>
      expect(await SecureStore.getItemAsync(SIGNED_OUT_NOTICE_KEY)).toBeNull(),
    );
    // Still shown for as long as this run lasts.
    expect(screen.getByTestId('welcome-deleted-banner')).toBeOnTheScreen();
    await second.unmount();

    await launch(store, <WelcomeScreen />);
    expect(screen.getByText('signedOut:-:-')).toBeOnTheScreen();
    expect(screen.queryByTestId('welcome-deleted-banner')).toBeNull();
  });

  it('signing in forgets it', async () => {
    const store = phoneStore(true);
    const first = await launch(store);
    await act(() => session.signOutDeletedAccount(SCHEDULED));
    await act(() =>
      session.signIn(
        {
          accessToken: 'a',
          accessTokenExpiresInSeconds: 1800,
          refreshToken: 'r',
          refreshTokenExpiresInSeconds: 2592000,
        },
        USER,
      ),
    );
    expect(await SecureStore.getItemAsync(SIGNED_OUT_NOTICE_KEY)).toBeNull();
    await first.unmount();
  });

  it('a reinstall forgets it (the iOS Keychain outlives the app)', async () => {
    await SecureStore.setItemAsync(
      SIGNED_OUT_NOTICE_KEY,
      JSON.stringify({ reason: 'account_deleted', scheduledFor: SCHEDULED }),
    );
    resetInstallMarkerForTests();
    await forgetPreviousInstall();
    expect(await SecureStore.getItemAsync(SIGNED_OUT_NOTICE_KEY)).toBeNull();
  });

  it('an unreadable notice is ignored', async () => {
    await SecureStore.setItemAsync(SIGNED_OUT_NOTICE_KEY, '{not json');
    await launch(phoneStore(false));
    expect(screen.getByText('signedOut:-:-')).toBeOnTheScreen();
  });
});
