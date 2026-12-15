import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { StoredSession, TokenStore } from '@/core/api';
import { platformFetch } from '@/core/api/platform-fetch';

import { SessionProvider, useSession, type Session } from './SessionProvider';

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));

const HOUR = 3_600_000;

function memoryStore(
  initial: StoredSession | null,
): TokenStore & { current: StoredSession | null } {
  const s = {
    current: initial,
    load: async () => s.current,
    save: async (next: StoredSession) => void (s.current = next),
    clear: async () => void (s.current = null),
  };
  return s;
}

/** Records every call; /auth/refresh answers `refresh`, everything else `other`. */
function fakeServer(
  refresh: () => Response,
  other: () => Response = () => new Response(null, { status: 204 }),
) {
  const calls: { path: string; auth: string | null; body: unknown }[] = [];
  (platformFetch as jest.Mock).mockImplementation(async (req: Request) => {
    const path = new URL(req.url).pathname;
    const text = req.method === 'GET' ? '' : await req.text();
    calls.push({
      path,
      auth: req.headers.get('Authorization'),
      body: text ? JSON.parse(text) : null,
    });
    return path === '/auth/refresh' ? refresh() : other();
  });
  return calls;
}

const rotated = () =>
  Response.json({
    accessToken: 'access-2',
    accessTokenExpiresInSeconds: 1800,
    refreshToken: 'refresh-2',
    refreshTokenExpiresInSeconds: 2592000,
  });

let session: Session;
function Probe({ onSession }: { onSession: (s: Session) => void }) {
  const current = useSession();
  useEffect(() => onSession(current), [current, onSession]);
  return <Text>{`${current.status}:${current.signedOutReason ?? '-'}`}</Text>;
}
const keep = (s: Session) => {
  session = s;
};

async function renderSignedIn(stored: StoredSession) {
  const store = memoryStore(stored);
  await render(
    <SessionProvider store={store}>
      <Probe onSession={keep} />
    </SessionProvider>,
  );
  await waitFor(() => expect(screen.getByText('signedIn:-')).toBeOnTheScreen());
  return store;
}

beforeEach(() => (platformFetch as jest.Mock).mockReset());

describe('signOut', () => {
  it('refreshes an expired token first, then sends the rotated refresh token', async () => {
    const calls = fakeServer(rotated);
    const store = await renderSignedIn({
      accessToken: 'access-1',
      accessExpiresAt: Date.now() - 1,
      refreshToken: 'refresh-1',
      userId: USER,
    });
    await act(() => session.signOut());

    expect(calls.map((c) => c.path)).toEqual(['/auth/refresh', '/auth/logout']);
    const logout = calls[1]!;
    expect(logout.auth).toBe('Bearer access-2');
    expect(logout.body).toEqual({ refreshToken: 'refresh-2' }); // not the spent refresh-1
    expect(store.current).toBeNull();
    expect(screen.getByText('signedOut:user')).toBeOnTheScreen();
  });

  it('forgets the tokens on this phone even when offline', async () => {
    (platformFetch as jest.Mock).mockRejectedValue(new Error('offline'));
    const store = await renderSignedIn({
      accessToken: 'access-1',
      accessExpiresAt: Date.now() + HOUR,
      refreshToken: 'refresh-1',
      userId: USER,
    });
    await act(() => session.signOut());
    expect(store.current).toBeNull();
    expect(screen.getByText('signedOut:user')).toBeOnTheScreen();
  });
});

describe('a session ended by the server', () => {
  it('a late 401 whose refresh is refused signs out, with the reason', async () => {
    fakeServer(
      () =>
        Response.json(
          { error: { code: 'session_revoked', message: 'You logged in on another phone.' } },
          { status: 401 },
        ),
      () => Response.json({ error: { code: 'token_expired', message: 'x' } }, { status: 401 }),
    );
    const store = await renderSignedIn({
      accessToken: 'access-1',
      accessExpiresAt: Date.now() + HOUR, // looks fresh here; the server has revoked it
      refreshToken: 'refresh-1',
      userId: USER,
    });
    await act(async () => {
      await session.api.GET('/me');
    });
    expect(store.current).toBeNull();
    expect(screen.getByText('signedOut:session_revoked')).toBeOnTheScreen();
  });
});
