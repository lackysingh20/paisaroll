/**
 * An answer that starts and then stalls: the headers arrive, the body never ends (offline-sync §11:
 * 15 s for the whole answer). Sync, the shared token refresh, a normal screen and a statement upload
 * each give up in time and carry on, through the app's real `platformFetch`.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import {
  createAuthFetch,
  createSecureTokenStore,
  platformFetch,
  REQUEST_TIMEOUT_MS,
  type StoredSession,
} from '@/core/api';
import {
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type Phone,
} from '@/core/outbox/testing/sync-harness';
import { resetMemoryCacheForTests } from '@/features/spends/data/remote';
import { uploadStatement, UPLOAD_TIMEOUT_MS } from '@/features/statements/data/upload';

jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ bytes: async () => new Uint8Array(), delete() {} })),
}));

const NOW = Date.parse('2026-12-10T06:30:00.000Z');
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const BILLS = { bills: [] };

/** Headers and the start of a body, then nothing. */
const stalled = (status = 200) =>
  new Response(
    new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode('{"results":[')) }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );

/** The network under `platformFetch`. */
function network(answer: (request: Request) => Promise<Response>) {
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation((url, init) =>
      answer(new Request(url as string, { ...init, signal: undefined })),
    );
}
const session = (accessExpiresAt = NOW + 3_600_000): StoredSession => ({
  accessToken: 'a',
  accessExpiresAt,
  refreshToken: 'r',
  userId: USER,
});
/** What became of a call, without waiting for it. */
function watch(call: Promise<unknown>) {
  const seen: { outcome?: unknown } = {};
  call.then(
    (value) => (seen.outcome = value),
    (error: unknown) => (seen.outcome = error),
  );
  return seen;
}

beforeEach(() => void jest.useFakeTimers({ now: NOW }));
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('sync', () => {
  let phone: Phone;
  afterEach(() => phone.kill());

  it.each(['the push', 'the pull'])(
    'gives up on %s after 15 s, then saves the change once',
    async (which) => {
      await resetPhones();
      const server = fakeServer({ now: Date.now });
      let stall = true;
      network(async (request) => {
        const isPush = request.method === 'POST';
        const answer = await server.fetch(request);
        if (!stall || isPush !== (which === 'the push')) return answer;
        stall = false;
        return stalled();
      });
      phone = await startPhone({
        server: { fetch: platformFetch },
        now: Date.now,
        wait: (until) => void jest.setSystemTime(until),
      });
      phone.store.createEntry(spend(10_000, '2026-12-10'));

      const first = watch(phone.engine.sync());
      await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
      expect(first.outcome).toBeUndefined();
      await jest.advanceTimersByTimeAsync(1);
      expect(first.outcome).toMatchObject({ state: 'waiting' });

      expect(await phone.drain()).toEqual({ state: 'done' });
      expect(server.live()).toHaveLength(1);
      expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
    },
  );
});

describe('the shared token refresh', () => {
  it('lets every waiting request go after 15 s, and the next one refreshes again', async () => {
    let refreshes = 0;
    network(async (request) => {
      if (!request.url.endsWith('/auth/refresh')) return Response.json(BILLS);
      refreshes += 1;
      if (refreshes === 1) return stalled();
      return Response.json({
        accessToken: 'a2',
        accessTokenExpiresInSeconds: 1800,
        refreshToken: 'r2',
        refreshTokenExpiresInSeconds: 2_592_000,
      });
    });
    let current: StoredSession | null = session(NOW - 1);
    const onSignedOut = jest.fn();
    const auth = createAuthFetch({
      baseUrl: 'https://api.test',
      store: {
        load: async () => current,
        save: async (next) => void (current = next),
        clear: async () => void (current = null),
      },
      getDeviceId: () => 'd',
      fetch: platformFetch,
      now: Date.now,
      onSignedOut,
    });
    const get = () => auth.fetch(new Request('https://api.test/bills'));

    const waiting = [watch(get()), watch(get())];
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    for (const { outcome } of waiting) expect(outcome).toMatchObject({ kind: 'timeout' });
    expect(refreshes).toBe(1);
    expect(onSignedOut).not.toHaveBeenCalled();

    expect((await get()).status).toBe(200);
    expect(refreshes).toBe(2);
  });
});

describe('a normal screen', () => {
  it('P-Bills stops loading after 15 s and loads on Try again', async () => {
    jest.useFakeTimers({ now: NOW, advanceTimers: true });
    resetMemoryCacheForTests();
    await createSecureTokenStore().save(session());
    let stall = true;
    network(async (request) => {
      const path = new URL(request.url).pathname;
      if (path !== '/bills') return Response.json({ error: {} }, { status: 404 });
      return stall ? stalled() : Response.json(BILLS);
    });
    await renderRouter('./src/app', { initialUrl: '/bills' });
    await act(() => jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 1_000));
    const again = await screen.findByRole('button', { name: 'Try again' });

    stall = false;
    await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(again);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeOnTheScreen(),
    );
  });
});

describe('a statement upload (its own 60 s limit, PRD §3.4)', () => {
  const RealFormData = globalThis.FormData;
  afterEach(() => void (globalThis.FormData = RealFormData));

  it('gives up when the answer stalls', async () => {
    // Expo's FormData takes the file part as it is; Node's doesn't.
    globalThis.FormData = class {
      append() {}
    } as unknown as typeof FormData;
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => stalled());
    const upload = watch(
      uploadStatement(async () => session(), {
        file: { uri: 'file:///s.pdf', name: 's.pdf' },
        consentDocumentVersion: '2026-12',
      }),
    );
    await jest.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS);
    expect(upload.outcome).toMatchObject({ name: 'ApiError', code: 'timeout' });
  });
});
