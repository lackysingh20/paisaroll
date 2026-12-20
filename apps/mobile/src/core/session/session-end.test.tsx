import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { StoredSession } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

import { endedOnAnotherPhone, SessionProvider, useSession, type Session } from './SessionProvider';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const stored: StoredSession = {
  accessToken: 'access-1',
  accessExpiresAt: 0,
  refreshToken: 'refresh-1',
  userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
};

let session: Session;
function Probe() {
  const current = useSession();
  useEffect(() => void (session = current), [current]);
  return <Text>{`${current.status}:${current.signedOutDetail ?? '-'}`}</Text>;
}

async function renderWith(refreshError: Record<string, unknown>) {
  (platformFetch as jest.Mock).mockImplementation(async () =>
    Response.json({ error: refreshError }, { status: 401 }),
  );
  let current: StoredSession | null = stored;
  await render(
    <SessionProvider
      store={{
        load: async () => current,
        save: async (next) => void (current = next),
        clear: async () => void (current = null),
      }}
    >
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(screen.getByText(/^signedIn/)).toBeOnTheScreen());
  await act(async () => void (await session.ensureFresh()));
}

describe('why the session ended, for P-Welcome (PRD §4.2 banners)', () => {
  it('keeps the server’s reason next to the code', async () => {
    await renderWith({ code: 'session_revoked', message: 'x', reason: 'signed_in_elsewhere' });
    await waitFor(() =>
      expect(screen.getByText('signedOut:signed_in_elsewhere')).toBeOnTheScreen(),
    );
    expect(session.signedOutReason).toBe('session_revoked');
    expect(endedOnAnotherPhone(session)).toBe(true);
  });

  it('a revoked session without that reason is not "another phone"', async () => {
    await renderWith({ code: 'session_revoked', message: 'x', reason: 'admin_revoke' });
    await waitFor(() => expect(screen.getByText('signedOut:admin_revoke')).toBeOnTheScreen());
    expect(endedOnAnotherPhone(session)).toBe(false);
  });

  it('only the exact pair counts', () => {
    const check = (signedOutReason: string | null, signedOutDetail: string | null) =>
      endedOnAnotherPhone({ signedOutReason, signedOutDetail });
    expect(check('session_revoked', 'signed_in_elsewhere')).toBe(true);
    expect(check('session_revoked', null)).toBe(false);
    expect(check('refresh_reused', 'signed_in_elsewhere')).toBe(false);
    expect(check('account_deleted', null)).toBe(false);
    expect(check(null, null)).toBe(false);
  });
});
