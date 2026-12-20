import { createAuthFetch, type StoredSession, type TokenStore } from './auth-fetch';

const BASE = 'https://api.test';
const MIN = 60_000;

function memoryStore(
  initial: StoredSession | null,
): TokenStore & { current: StoredSession | null } {
  const s = {
    current: initial,
    load: async () => s.current,
    save: async (next: StoredSession) => {
      s.current = next;
    },
    clear: async () => {
      s.current = null;
    },
  };
  return s;
}

interface FakeServer {
  fetch: jest.Mock<Promise<Response>, [Request, (AbortSignal | null)?]>;
  refreshCalls: () => number;
  /** Access tokens the server accepts. */
  valid: Set<string>;
}

/** A tiny server: /auth/refresh rotates tokens; other paths need a valid bearer token. */
function fakeServer(
  opts: { refreshStatus?: number; refreshCode?: string; refreshThrows?: boolean } = {},
): FakeServer {
  let n = 0;
  const valid = new Set<string>();
  const fetch = jest.fn(async (req: Request, _signal?: AbortSignal | null) => {
    const url = new URL(req.url);
    if (url.pathname === '/auth/refresh') {
      if (opts.refreshThrows) throw new TypeError('Network request failed');
      const body = (await req.json()) as { refreshToken: string; deviceId: string };
      if (opts.refreshStatus) {
        return Response.json(
          { error: { code: opts.refreshCode ?? 'refresh_invalid', message: 'x' } },
          { status: opts.refreshStatus },
        );
      }
      n += 1;
      const access = `access-${n}`;
      valid.add(access);
      return Response.json({
        accessToken: access,
        accessTokenExpiresInSeconds: 1800,
        refreshToken: `refresh-${n}-from-${body.refreshToken}-${body.deviceId}`,
        refreshTokenExpiresInSeconds: 2592000,
      });
    }
    if (url.pathname === '/config') return Response.json({ public: true });
    const auth = req.headers.get('Authorization') ?? '';
    if (!valid.has(auth.replace('Bearer ', ''))) {
      return Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 });
    }
    return Response.json({ ok: true, echo: req.method === 'POST' ? await req.text() : null });
  });
  return {
    fetch,
    valid,
    refreshCalls: () => fetch.mock.calls.filter(([r]) => r.url.endsWith('/auth/refresh')).length,
  };
}

function setup(session: StoredSession | null, server = fakeServer(), now = 1_000_000) {
  const store = memoryStore(session);
  const onSignedOut = jest.fn();
  const { fetch: authFetch, ensureFresh } = createAuthFetch({
    baseUrl: BASE,
    store,
    getDeviceId: () => 'device-1',
    fetch: server.fetch,
    now: () => now,
    onSignedOut,
  });
  return { authFetch, ensureFresh, store, server, onSignedOut };
}

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

const fresh = (token = 'access-0', now = 1_000_000): StoredSession => ({
  accessToken: token,
  accessExpiresAt: now + 30 * MIN,
  refreshToken: 'refresh-0',
  userId: USER,
});

describe('authFetch', () => {
  it('sends the bearer token on protected routes', async () => {
    const server = fakeServer();
    server.valid.add('access-0');
    const { authFetch } = setup(fresh(), server);
    const res = await authFetch(new Request(`${BASE}/me`));
    expect(res.status).toBe(200);
    expect(server.fetch.mock.calls[0]![0].headers.get('Authorization')).toBe('Bearer access-0');
  });

  it('never sends a token to public routes', async () => {
    const { authFetch, server } = setup(fresh());
    await authFetch(new Request(`${BASE}/config`));
    expect(server.fetch.mock.calls[0]![0].headers.get('Authorization')).toBeNull();
  });

  // POST /auth/otp/send has no `security` (a login code needs none), but the API needs the caller's
  // token for every other purpose (export, delete, phone change: otp-service.ts sendOtp).
  it('sends the token with a code request when signed in, so export and delete codes can be sent', async () => {
    const server = fakeServer();
    server.valid.add('access-0');
    const { authFetch } = setup(fresh(), server);
    const res = await authFetch(
      new Request(`${BASE}/auth/otp/send`, {
        method: 'POST',
        body: JSON.stringify({ phone: '+919876543210', purpose: 'export' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(server.fetch.mock.calls[0]![0].headers.get('Authorization')).toBe('Bearer access-0');
  });

  it('sends a login code request with no token when signed out', async () => {
    const { authFetch, server } = setup(null);
    await authFetch(
      new Request(`${BASE}/auth/otp/send`, {
        method: 'POST',
        body: JSON.stringify({ phone: '+919876543210', purpose: 'login' }),
      }),
    );
    expect(server.fetch.mock.calls[0]![0].headers.get('Authorization')).toBeNull();
    expect(server.refreshCalls()).toBe(0);
  });

  it('refreshes before the request when the access token has under a minute left', async () => {
    const now = 1_000_000;
    const { authFetch, server, store } = setup({ ...fresh(), accessExpiresAt: now + 30_000 });
    const res = await authFetch(new Request(`${BASE}/me`));
    expect(res.status).toBe(200);
    expect(server.refreshCalls()).toBe(1);
    expect(store.current?.accessToken).toBe('access-1');
    expect(store.current?.refreshToken).toBe('refresh-1-from-refresh-0-device-1');
    expect(store.current?.userId).toBe(USER);
  });

  it('on a 401, refreshes once and retries the same request with its body', async () => {
    // access-0 looks fresh locally but the server has revoked it.
    const { authFetch, server } = setup(fresh());
    const res = await authFetch(
      new Request(`${BASE}/consents/marketing`, { method: 'POST', body: '{"status":"granted"}' }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, echo: '{"status":"granted"}' });
    expect(server.refreshCalls()).toBe(1);
  });

  it('runs one refresh for many concurrent requests (rotation reuse would revoke the session)', async () => {
    const now = 1_000_000;
    const { authFetch, server } = setup({ ...fresh(), accessExpiresAt: now - 1 });
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map(() => authFetch(new Request(`${BASE}/me`))),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(server.refreshCalls()).toBe(1);
  });

  it('retries at most once', async () => {
    const server = fakeServer();
    // The server never accepts any token for this path.
    server.fetch.mockImplementation(async (req: Request) =>
      new URL(req.url).pathname === '/auth/refresh'
        ? Response.json({
            accessToken: 'a',
            accessTokenExpiresInSeconds: 1800,
            refreshToken: 'r',
            refreshTokenExpiresInSeconds: 1,
          })
        : Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 }),
    );
    const { authFetch } = setup(fresh(), server);
    const res = await authFetch(new Request(`${BASE}/me`));
    expect(res.status).toBe(401);
    expect(server.fetch).toHaveBeenCalledTimes(3); // request, refresh, one retry
  });

  it('signs out and clears tokens when the refresh token is rejected', async () => {
    const { authFetch, store, onSignedOut } = setup(fresh(), fakeServer({ refreshStatus: 401 }));
    const res = await authFetch(new Request(`${BASE}/me`));
    expect(res.status).toBe(401);
    expect(store.current).toBeNull();
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledWith('refresh_invalid');
  });

  it('says why: another phone signed in (session_revoked)', async () => {
    const server = fakeServer({ refreshStatus: 401, refreshCode: 'session_revoked' });
    const { authFetch, onSignedOut } = setup(fresh(), server);
    await authFetch(new Request(`${BASE}/me`));
    expect(onSignedOut).toHaveBeenCalledWith('session_revoked');
  });

  it('signs out when the server says the token belongs to another device (403)', async () => {
    const server = fakeServer({ refreshStatus: 403, refreshCode: 'device_mismatch' });
    const { authFetch, store, onSignedOut } = setup(fresh(), server);
    await authFetch(new Request(`${BASE}/me`));
    expect(store.current).toBeNull();
    expect(onSignedOut).toHaveBeenCalledWith('device_mismatch');
  });

  it('keeps the session and reports the server error when a refresh fails with 5xx', async () => {
    const now = 1_000_000;
    const session = { ...fresh(), accessExpiresAt: now - 1 };
    const server = fakeServer({ refreshStatus: 503, refreshCode: 'service_unavailable' });
    const { authFetch, store, onSignedOut } = setup(session, server);
    await expect(authFetch(new Request(`${BASE}/me`))).rejects.toEqual(
      expect.objectContaining({ name: 'ApiError', status: 503, code: 'service_unavailable' }),
    );
    expect(store.current).toEqual(session);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("passes the caller's abort signal to the request and to its retry", async () => {
    const { authFetch, server } = setup(fresh()); // access-0 is revoked: 401, refresh, retry
    const controller = new AbortController();
    await authFetch(new Request(`${BASE}/me`, { signal: controller.signal }));
    const calls = server.fetch.mock.calls.filter(([r]) => r.url.endsWith('/me'));
    expect(calls).toHaveLength(2);
    for (const [, signal] of calls) expect(signal?.aborted).toBe(false);
    controller.abort();
    for (const [, signal] of calls) expect(signal?.aborted).toBe(true);
  });

  it("never lets one caller's abort cancel the shared refresh", async () => {
    const { authFetch, server } = setup(fresh());
    await authFetch(new Request(`${BASE}/me`, { signal: new AbortController().signal }));
    const refresh = server.fetch.mock.calls.find(([r]) => r.url.endsWith('/auth/refresh'));
    expect(refresh?.[1]).toBeUndefined();
  });

  it('keeps the session when the refresh fails for lack of network', async () => {
    const now = 1_000_000;
    const session = { ...fresh(), accessExpiresAt: now - 1 };
    const { authFetch, store, onSignedOut } = setup(session, fakeServer({ refreshThrows: true }));
    await expect(authFetch(new Request(`${BASE}/me`))).rejects.toThrow('Network request failed');
    expect(store.current).toEqual(session);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('ensureFresh() rotates an expiring session and returns the new tokens', async () => {
    const now = 1_000_000;
    const { ensureFresh, store } = setup({ ...fresh(), accessExpiresAt: now + 10_000 });
    const session = await ensureFresh();
    expect(session?.refreshToken).toBe('refresh-1-from-refresh-0-device-1');
    expect(store.current).toEqual(session);
  });

  it('ensureFresh() leaves a fresh session alone', async () => {
    const { ensureFresh, server } = setup(fresh());
    expect(await ensureFresh()).toEqual(fresh());
    expect(server.refreshCalls()).toBe(0);
  });

  it('sends protected requests without a token when signed out, so the server answers 401', async () => {
    const { authFetch, server } = setup(null);
    const res = await authFetch(new Request(`${BASE}/me`));
    expect(res.status).toBe(401);
    expect(server.refreshCalls()).toBe(0);
  });
});
