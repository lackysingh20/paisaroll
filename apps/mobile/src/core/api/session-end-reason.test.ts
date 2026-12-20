import { createAuthFetch, type StoredSession } from './auth-fetch';

const BASE = 'https://api.test';

const session: StoredSession = {
  accessToken: 'access-0',
  accessExpiresAt: 0, // expired, so the next request refreshes first
  refreshToken: 'refresh-0',
  userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
};

function setup(refreshError: Record<string, unknown>) {
  let current: StoredSession | null = session;
  const onSignedOut = jest.fn();
  const { fetch } = createAuthFetch({
    baseUrl: BASE,
    store: {
      load: async () => current,
      save: async (next) => void (current = next),
      clear: async () => void (current = null),
    },
    getDeviceId: () => 'device-1',
    fetch: async () => Response.json({ error: refreshError }, { status: 401 }),
    now: () => 1_000_000,
    onSignedOut,
  });
  return { fetch, onSignedOut };
}

// Lane C item 4: P-Welcome's "You logged in on another phone" banner needs the server's reason
// (auth-sessions.md §10: `session_revoked` + `reason`), not only the code.
describe('the session-end reason', () => {
  it('passes the server’s reason through with the code', async () => {
    const { fetch, onSignedOut } = setup({
      code: 'session_revoked',
      message: 'x',
      reason: 'signed_in_elsewhere',
    });
    await fetch(new Request(`${BASE}/me`));
    expect(onSignedOut).toHaveBeenCalledWith('session_revoked', 'signed_in_elsewhere');
  });

  it('without a reason (or a reason that isn’t text), only the code', async () => {
    const a = setup({ code: 'refresh_reused', message: 'x' });
    await a.fetch(new Request(`${BASE}/me`));
    expect(a.onSignedOut.mock.calls).toEqual([['refresh_reused']]);
    const b = setup({ code: 'session_revoked', message: 'x', reason: 7 });
    await b.fetch(new Request(`${BASE}/me`));
    expect(b.onSignedOut.mock.calls).toEqual([['session_revoked']]);
  });
});
