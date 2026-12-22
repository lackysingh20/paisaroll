import { act, render, screen, waitFor } from '@testing-library/react-native';
import * as ExpoSQLite from 'expo-sqlite';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import type { StoredSession, TokenStore } from '@/core/api';
import { loadDeviceId } from '@/core/api/device';
import { platformFetch } from '@/core/api/platform-fetch';
import { SessionProvider, useSession, type Session } from '@/core/session/SessionProvider';

import { OutboxProvider, useOutbox } from './OutboxProvider';
import type { Outbox } from './types';

// The __mocks__ stand-in, with its test helpers.
const { testing } = ExpoSQLite as unknown as SqliteMock;

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const FILE = `user-${USER}.db`;

const signedIn = (): StoredSession => ({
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

/** The launch pull finds nothing; a push answers 503 (sync waits); /auth/* as given. */
function server(onAuth: (path: string) => Response = () => new Response(null, { status: 204 })) {
  const paths: string[] = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    paths.push(`${req.method} ${path}`);
    if (path.startsWith('/auth/')) return onAuth(path);
    if (req.method === 'GET') {
      return Response.json({ changes: [], nextCursor: 'c1:0', hasMore: false, syncEpoch: 1 });
    }
    return new Response('{}', { status: 503, headers: { 'Retry-After': '600' } });
  });
  return paths;
}

let outbox: Outbox | null = null;
let session: Session;
function Probe({ onReady }: { onReady: (o: Outbox | null, s: Session) => void }) {
  const current = useOutbox();
  const s = useSession();
  useEffect(() => onReady(current, s), [current, s, onReady]);
  return <Text>{current ? 'outbox ready' : 'no outbox'}</Text>;
}
const keep = (o: Outbox | null, s: Session) => {
  outbox = o;
  session = s;
};

async function renderApp(store: TokenStore) {
  await render(
    <SessionProvider store={store}>
      <OutboxProvider>
        <Probe onReady={keep} />
      </OutboxProvider>
    </SessionProvider>,
  );
}

beforeAll(() => loadDeviceId());
beforeEach(() => testing.reset());

describe('OutboxProvider', () => {
  it("opens the signed-in user's database and saves entries offline", async () => {
    const paths = server();
    await renderApp(memoryStore(signedIn()));
    await waitFor(() => expect(screen.getByText('outbox ready')).toBeOnTheScreen());
    expect(testing.exists(FILE)).toBe(true);
    expect(outbox!.wasReset).toBe(false);

    let id = '';
    await act(async () => {
      id = outbox!.createEntry({
        type: 'expense',
        amountPaise: 24000,
        category: 'food',
        entryDate: '2026-12-05',
        source: 'manual',
      }).id;
    });
    expect(outbox!.getEntry(id)).toMatchObject({ amountPaise: 24000, syncState: 'pending' });
    // Pushed 2 seconds after the write (the debounce).
    await waitFor(() => expect(paths).toContain('POST /entries'), { timeout: 5000 });
  });

  it('a voluntary sign-out deletes the database from the phone (offline-sync §12)', async () => {
    server();
    await renderApp(memoryStore(signedIn()));
    await waitFor(() => expect(screen.getByText('outbox ready')).toBeOnTheScreen());
    await act(() => session.signOut());
    await waitFor(() => expect(screen.getByText('no outbox')).toBeOnTheScreen());
    expect(testing.exists(FILE)).toBe(false);
  });

  it('signing back in as the same account never serves the closed outbox', async () => {
    server();
    const statuses: string[] = [];
    // Like Home: reads the outbox while rendering.
    function Reader() {
      const current = useOutbox();
      const s = useSession();
      useEffect(() => keep(current, s), [current, s]);
      const text = current ? `${current.status().pending} pending` : 'no outbox';
      useEffect(() => void statuses.push(`${s.status}: ${text}`));
      return <Text>{text}</Text>;
    }
    await render(
      <SessionProvider store={memoryStore(signedIn())}>
        <OutboxProvider>
          <Reader />
        </OutboxProvider>
      </SessionProvider>,
    );
    expect(await screen.findByText('0 pending')).toBeOnTheScreen();
    await act(() => session.signOut());
    expect(screen.getByText('no outbox')).toBeOnTheScreen();
    statuses.length = 0;
    await act(() =>
      session.signIn(
        {
          accessToken: 'access-2',
          accessTokenExpiresInSeconds: 900,
          refreshToken: 'refresh-2',
          refreshTokenExpiresInSeconds: 86_400,
        },
        USER,
      ),
    );
    expect(await screen.findByText('0 pending')).toBeOnTheScreen();
    // Nothing to read until the new database is open.
    expect(statuses[0]).toBe('signedIn: no outbox');
  });

  it('a forced sign-out keeps the encrypted database for the same user (offline-sync §12)', async () => {
    // Sync finds the access token rejected, and the refresh says the session was revoked.
    const paths: string[] = [];
    (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
      const path = new URL(req.url).pathname;
      paths.push(path);
      if (path === '/auth/refresh') {
        return Response.json(
          { error: { code: 'session_revoked', message: 'Signed in elsewhere' } },
          { status: 401 },
        );
      }
      return new Response('{}', { status: 401 });
    });
    await renderApp(memoryStore(signedIn()));
    await waitFor(() => expect(session.signedOutReason).toBe('session_revoked'));
    expect(screen.getByText('no outbox')).toBeOnTheScreen();
    expect(testing.exists(FILE)).toBe(true);
  });
});
