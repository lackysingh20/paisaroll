/**
 * Token refreshes racing with other requests, a sign-out, a new sign-in and sync (auth-sessions §6;
 * offline-sync §11, §16 scenario 14). The stand-in api rotates refresh tokens and revokes the
 * session when a spent one comes back, as the real one does.
 */
import {
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type Phone,
} from '@/core/outbox/testing/sync-harness';

import { createAuthFetch, type StoredSession } from './auth-fetch';

const NOW = Date.parse('2026-12-10T06:30:00.000Z');
const TODAY = '2026-12-10';
const ASHA = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const RAVI = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e90';
const HOUR = 3_600_000;

const session = (userId: string, n = 0): StoredSession => ({
  accessToken: `${userId}-access-${n}`,
  accessExpiresAt: NOW + HOUR,
  refreshToken: `${userId}-refresh-${n}`,
  userId,
});
const refused = (status: number, code: string) =>
  Response.json({ error: { code, message: 'x' } }, { status });

/** /auth/refresh rotates; every other route needs the newest access token, then goes to `routes`. */
function authServer(routes: (request: Request, userId: string) => Promise<Response>) {
  const live = new Map<string, number>();
  const spent = new Set<string>();
  const accepted: string[] = [];
  let refreshes = 0;
  let onRefresh: (() => Promise<Response | void>) | undefined;
  return {
    /** Access tokens of the requests it let through. */
    accepted,
    refreshes: () => refreshes,
    /** The user's access token stops working (30 minutes are over). */
    expire: (userId: string) => void live.delete(userId),
    accept: (userId: string, n: number) => void live.set(userId, n),
    /** Runs before each refresh is answered; a Response replaces the answer. */
    duringRefresh: (hook?: () => Promise<Response | void>) => void (onRefresh = hook),
    async fetch(request: Request): Promise<Response> {
      if (new URL(request.url).pathname === '/auth/refresh') {
        refreshes += 1;
        const { refreshToken } = (await request.json()) as { refreshToken: string };
        const instead = await onRefresh?.();
        if (instead) return instead;
        if (spent.has(refreshToken)) return refused(401, 'refresh_reused');
        spent.add(refreshToken);
        const [, userId, n] = /^(.*)-refresh-(\d+)$/.exec(refreshToken)!;
        live.set(userId!, Number(n) + 1);
        const next = session(userId!, Number(n) + 1);
        return Response.json({
          accessToken: next.accessToken,
          accessTokenExpiresInSeconds: 1800,
          refreshToken: next.refreshToken,
          refreshTokenExpiresInSeconds: 2_592_000,
        });
      }
      const token = request.headers.get('Authorization')?.slice('Bearer '.length) ?? '';
      const [, userId, n] = /^(.*)-access-(\d+)$/.exec(token) ?? [];
      if (!userId || live.get(userId) !== Number(n)) return refused(401, 'token_expired');
      accepted.push(token);
      return routes(request, userId);
    },
  };
}
type AuthServer = ReturnType<typeof authServer>;

function app(server: Pick<AuthServer, 'fetch'>, start: StoredSession | null = session(ASHA)) {
  const store = {
    current: start,
    load: async () => store.current,
    save: async (next: StoredSession) => void (store.current = next),
    clear: async () => void (store.current = null),
  };
  const onSignedOut = jest.fn();
  const auth = createAuthFetch({
    baseUrl: 'https://api.test',
    store,
    getDeviceId: () => 'device-1',
    fetch: server.fetch,
    now: () => Date.now(),
    onSignedOut,
  });
  const get = (path = '/me') => auth.fetch(new Request(`https://api.test${path}`));
  return { ...auth, store, onSignedOut, get };
}
/** A promise and the function that settles it. */
function gate() {
  let open!: () => void;
  const passed = new Promise<void>((resolve) => (open = resolve));
  return { open, passed };
}

beforeEach(() => void jest.useFakeTimers({ now: NOW, advanceTimers: true }));
afterEach(() => void jest.useRealTimers());

describe('several requests refused at once', () => {
  const ok = async () => Response.json({ ok: true });

  it('share one refresh, and all retry with the new token', async () => {
    const server = authServer(ok); // no live token yet: every first try is a 401
    const { get, store } = app(server);
    const answers = await Promise.all(['/me', '/goals', '/bills', '/coins'].map(get));
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200, 200]);
    expect(server.refreshes()).toBe(1);
    expect(server.accepted).toEqual(Array(4).fill(`${ASHA}-access-1`));
    expect(store.current).toMatchObject({ refreshToken: `${ASHA}-refresh-1` });
  });

  it('a 401 that arrives after the refresh is over uses the new token, with no second refresh', async () => {
    const server = authServer(ok);
    const late = gate();
    let first = true;
    const { get } = app({
      fetch: async (request) => {
        const slow = first && request.url.endsWith('/goals');
        const answer = await server.fetch(request);
        if (slow) {
          first = false;
          await late.passed;
        }
        return answer;
      },
    });
    const goals = get('/goals');
    expect((await get('/me')).status).toBe(200);
    late.open();
    expect((await goals).status).toBe(200);
    expect(server.refreshes()).toBe(1);
  });

  it('a refused refresh signs out once, and every request ends with its 401', async () => {
    const server = authServer(ok);
    server.duringRefresh(async () => refused(401, 'session_revoked'));
    const { get, store, onSignedOut } = app(server);
    const answers = await Promise.all(['/me', '/goals', '/bills'].map(get));
    expect(answers.map((a) => a.status)).toEqual([401, 401, 401]);
    expect(server.refreshes()).toBe(1);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(store.current).toBeNull();
    // Nothing keeps asking with a dead token.
    expect((await get()).status).toBe(401);
    expect(server.refreshes()).toBe(1);
  });
});

it.each([400, 401, 403])(
  'a %i page that isn’t the api’s (Wi-Fi sign-in, firewall) doesn’t end the session',
  async (status) => {
    const server = authServer(async () => Response.json({ ok: true }));
    const { get, store, onSignedOut } = app(server);
    server.duringRefresh(async () => new Response('<html>No</html>', { status }));
    await expect(get()).rejects.toMatchObject({ name: 'ApiError', status });
    expect(store.current).toEqual(session(ASHA));
    expect(onSignedOut).not.toHaveBeenCalled();

    server.duringRefresh();
    expect((await get()).status).toBe(200);
  },
);

describe('a session that ends while its refresh is on the way', () => {
  const ok = async () => Response.json({ ok: true });

  it('stays ended: the new tokens are not saved', async () => {
    const server = authServer(ok);
    const { get, store, onSignedOut } = app(server);
    server.duringRefresh(() => store.clear()); // the user signs out meanwhile
    expect((await get()).status).toBe(401);
    expect(store.current).toBeNull();
    expect(onSignedOut).not.toHaveBeenCalled(); // they already are
  });

  it.each([
    ['answered', undefined],
    ['refused', refused(401, 'session_revoked')],
  ])('leaves the next person’s session alone when it is %s', async (_, answer) => {
    const server = authServer(ok);
    const ravi = session(RAVI);
    const { get, store, onSignedOut } = app(server);
    server.duringRefresh(async () => {
      store.current = ravi;
      return answer;
    });
    expect((await get()).status).toBe(401);
    expect(store.current).toEqual(ravi);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('never sends one person’s request with another’s token', async () => {
    const server = authServer(ok);
    server.accept(RAVI, 0);
    const { get, store } = app({
      fetch: async (request) => {
        const answer = await server.fetch(request);
        store.current = session(RAVI); // Ravi signs in while Asha's 401 is on its way
        return answer;
      },
    });
    expect((await get()).status).toBe(401);
    expect(server.accepted).toEqual([]);
    expect(server.refreshes()).toBe(0);
  });
});

describe('sync while the token expires', () => {
  let phone: Phone;
  let entries: ReturnType<typeof fakeServer>;
  let server: AuthServer;
  beforeEach(async () => {
    await resetPhones();
    entries = fakeServer({ now: Date.now });
    server = authServer((request) => entries.fetch(request));
    server.accept(ASHA, 0);
  });
  afterEach(() => phone.kill());
  const start = (fetch: (request: Request) => Promise<Response>) =>
    startPhone({
      server: { fetch },
      now: Date.now,
      wait: (until) => void jest.setSystemTime(until),
    }).then((p) => (phone = p));
  const amounts = () => entries.live().map((e) => e.fields.amountPaise as number);
  const add = (from: number, to: number) => {
    for (let i = from; i <= to; i += 1) phone.store.createEntry(spend(i * 100, TODAY));
  };
  const EMPTY = { pending: 0, rejected: 0, stuck: 0 };

  it('before every request: each change lands once, in order, with screens asking too', async () => {
    const { fetch, get } = app(server);
    await start(async (request) => {
      server.expire(ASHA);
      const [answer] = await Promise.all([fetch(request), get('/entries'), get('/entries')]);
      return answer;
    });
    add(1, 250);
    phone.store.queueDeposit({
      ...{ id: 'deposit-1', goalId: 'trip', amountPaise: 50_000 },
      ...{ depositDate: TODAY, recordedAt: NOW },
    });
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(amounts()).toEqual(Array.from({ length: 250 }, (_, i) => (i + 1) * 100));
    expect(entries.deposits.size).toBe(1);
    const sent = entries.pushes().flatMap((p) => p.events.map((e) => e.eventId));
    expect(new Set(sent).size).toBe(sent.length); // no event was sent twice
    expect(phone.store.status()).toMatchObject(EMPTY);
  });

  it('a refresh that fails for now keeps every change, and the next try saves them once', async () => {
    const { fetch, store, onSignedOut } = app(server);
    await start(fetch);
    add(1, 3);
    server.expire(ASHA);
    server.duringRefresh(async () => {
      server.duringRefresh();
      return refused(503, 'service_unavailable');
    });
    expect(await phone.engine.sync()).toMatchObject({ state: 'waiting' });
    expect(phone.statuses()).toEqual(['queued', 'queued', 'queued']);
    expect(store.current).toEqual(session(ASHA));

    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(amounts()).toEqual([100, 200, 300]);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('a refused refresh stops sync with the changes kept, and signing in again saves them once', async () => {
    const { fetch, store, onSignedOut } = app(server);
    await start(fetch);
    add(1, 120);
    // The first batch is saved, then the session is revoked.
    entries.next(() => {
      server.expire(ASHA);
      server.duringRefresh(async () => refused(401, 'session_revoked'));
      return undefined;
    });
    expect(await phone.engine.sync()).toEqual({ state: 'stopped', reason: 'unauthorized' });
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(phone.store.status()).toMatchObject({ pending: 20, rejected: 0, stuck: 0 });

    server.duringRefresh();
    server.accept(ASHA, 5);
    store.current = session(ASHA, 5);
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(amounts()).toEqual(Array.from({ length: 120 }, (_, i) => (i + 1) * 100));
    expect(phone.store.status()).toMatchObject(EMPTY);
  });
});
