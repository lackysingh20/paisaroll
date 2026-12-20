import { act, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@paisaroll/ui';
import { useEffect } from 'react';

import type { StoredSession, TokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';

import { deletionDateParts } from './model/deletionDate';
import { WelcomeScreen } from './WelcomeScreen';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
// 1 Jan 2027, 10:00 IST.
const NOW = Date.parse('2027-01-01T10:00:00+05:30');

function memoryStore(): TokenStore {
  let current: StoredSession | null = {
    accessToken: 'access-1',
    accessExpiresAt: Date.now() + 3_600_000,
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

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  (platformFetch as jest.Mock).mockResolvedValue(new Response(null, { status: 204 }));
});
afterEach(() => jest.restoreAllMocks());

describe('P-Welcome account-deleted banner (PRD §4.2, §10.7)', () => {
  it('after deletion, says when the account will be deleted and how to keep it', async () => {
    await renderWelcome();
    expect(screen.queryByTestId('welcome-deleted-banner')).toBeNull();
    await act(() => session.signOutDeletedAccount('2027-01-30T00:00:00+05:30'));
    expect(screen.getByTestId('welcome-deleted-banner')).toBeOnTheScreen();
    expect(
      screen.getByText('Your account will be deleted on 30 Jan. Sign in before then to keep it.'),
    ).toBeOnTheScreen();
  });

  it('shows no banner after an ordinary sign-out', async () => {
    await renderWelcome();
    await act(() => session.signOut());
    expect(session.signedOutReason).toBe('user');
    expect(screen.queryByTestId('welcome-deleted-banner')).toBeNull();
  });
});

describe('deletionDateParts (copy-style §8: day month, year only if not this year, IST)', () => {
  it('reads the date in IST', () => {
    // 19:00 UTC on 29 Jan is 00:30 IST on 30 Jan.
    expect(deletionDateParts('2027-01-29T19:00:00Z', NOW)).toEqual({
      day: 30,
      month: 1,
      year: null,
    });
  });

  it('adds the year when it is not this year', () => {
    expect(
      deletionDateParts('2027-01-20T00:00:00+05:30', Date.parse('2026-12-21T10:00:00Z')),
    ).toEqual({ day: 20, month: 1, year: 2027 });
  });

  it('gives null for a date it cannot read', () => {
    expect(deletionDateParts('soon', NOW)).toBeNull();
  });
});
