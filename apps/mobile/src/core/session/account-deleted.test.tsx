import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoSQLite from 'expo-sqlite';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import type { StoredSession, TokenStore } from '@/core/api';
import { loadDeviceId } from '@/core/api/device';
import { platformFetch } from '@/core/api/platform-fetch';
import { OutboxProvider, useOutbox } from '@/core/outbox';

import { SessionProvider, useSession, type Session } from './SessionProvider';

const { testing } = ExpoSQLite as unknown as SqliteMock;

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const FILE = `user-${USER}.db`;
const SCHEDULED = '2027-01-19T00:00:00+05:30';

function memoryStore(): TokenStore & { current: StoredSession | null } {
  const s = {
    current: {
      accessToken: 'access-1',
      accessExpiresAt: Date.now() + 3_600_000,
      refreshToken: 'refresh-1',
      userId: USER,
    } as StoredSession | null,
    load: async () => s.current,
    save: async (next: StoredSession) => void (s.current = next),
    clear: async () => void (s.current = null),
  };
  return s;
}

let session: Session;
function Probe() {
  const current = useSession();
  const outbox = useOutbox();
  useEffect(() => {
    session = current;
  }, [current]);
  return (
    <Text>{`${current.status}:${current.signedOutReason ?? '-'}:${outbox ? 'db' : 'no-db'}`}</Text>
  );
}

beforeAll(() => loadDeviceId());
beforeEach(() => {
  testing.reset();
  (platformFetch as jest.Mock).mockReset();
});

describe('after the account is deleted (PRD §10.7)', () => {
  it('ends the session here with reason account_deleted and the erase date, without calling the server', async () => {
    const paths: string[] = [];
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
      paths.push(`${req.method} ${new URL(req.url).pathname}`);
      if (req.method === 'GET') {
        return Response.json({ changes: [], nextCursor: 'c1:0', hasMore: false, syncEpoch: 1 });
      }
      return new Response('{}', { status: 503, headers: { 'Retry-After': '600' } });
    });
    const store = memoryStore();
    await render(
      <SessionProvider store={store}>
        <OutboxProvider>
          <Probe />
        </OutboxProvider>
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByText('signedIn:-:db')).toBeOnTheScreen());
    expect(session.deletionScheduledFor).toBeNull();

    await act(() => session.signOutDeletedAccount(SCHEDULED));

    await waitFor(() =>
      expect(screen.getByText('signedOut:account_deleted:no-db')).toBeOnTheScreen(),
    );
    expect(store.current).toBeNull();
    expect(session.deletionScheduledFor).toBe(SCHEDULED);
    // Every session was already revoked by the deletion: no logout call.
    expect(paths).not.toContain('POST /auth/logout');
    // Entries on this phone go with the account (P-Delete warns about unsynced ones).
    expect(testing.exists(FILE)).toBe(false);
  });
});
