import { act, screen, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { StoredSession } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

import { SessionProvider, useSession, type Session } from './SessionProvider';
import { useLeaveWhenSignedOut } from './useLeaveWhenSignedOut';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

let session: Session;
const keep = (s: Session) => {
  session = s;
};
function Layout() {
  useLeaveWhenSignedOut();
  const current = useSession();
  useEffect(() => keep(current), [current]);
  return <Slot />;
}

const stored: StoredSession = {
  accessToken: 'a',
  accessExpiresAt: Date.now() + 3_600_000,
  refreshToken: 'r',
  userId: 'u',
};

function routes(initial: StoredSession | null) {
  let current = initial;
  const store = {
    load: async () => current,
    save: async (s: StoredSession) => void (current = s),
    clear: async () => void (current = null),
  };
  return {
    _layout: () => (
      <SessionProvider store={store}>
        <Layout />
      </SessionProvider>
    ),
    index: () => <Text>Start</Text>,
    goals: () => <Text>Goals</Text>,
  };
}

describe('useLeaveWhenSignedOut', () => {
  it('returns to the start when a signed-in session ends', async () => {
    await renderRouter(routes(stored), { initialUrl: '/goals' });
    await waitFor(() => expect(session.status).toBe('signedIn'));
    (platformFetch as jest.Mock).mockRejectedValue(new Error('offline'));
    await act(() => session.signOut());
    await waitFor(() => expect(screen).toHavePathname('/'));
    expect(screen.getByText('Start')).toBeOnTheScreen();
  });

  it('leaves a signed-out visitor where they are', async () => {
    await renderRouter(routes(null), { initialUrl: '/goals' });
    await waitFor(() => expect(session.status).toBe('signedOut'));
    expect(screen).toHavePathname('/goals');
  });
});
