/**
 * The app going to the background, coming back, and being killed there (offline-sync §11 "When sync
 * runs"). The app's own wiring (`startOutbox`) runs with real AppState events against a stand-in
 * server; the phone's database is Node's SQLite.
 */
import { addNetworkStateListener } from 'expo-network';
import createClient from 'openapi-fetch';
import { AppState, type AppStateStatus } from 'react-native';

import type { paths } from '@/core/api';
import { loadDeviceId } from '@/core/api/device';
import { openUserDatabase } from '@/core/db';

import { startOutbox } from './OutboxProvider';
import { FOREGROUND_INTERVAL_MS } from './scheduler';
import {
  answer,
  fakeServer,
  HOUR,
  MINUTE,
  resetPhones,
  spend,
  type FakeServer,
} from './testing/sync-harness';

const NOON = Date.parse('2026-12-10T06:30:00.000Z');
const TODAY = '2026-12-10';
const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const EMPTY = { pending: 0, rejected: 0, stuck: 0 };

let server: FakeServer;
let running: ReturnType<typeof startOutbox> | null;
const listeners = new Set<(state: AppStateStatus) => void>();
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

async function goTo(...states: AppStateStatus[]) {
  for (const state of states) {
    AppState.currentState = state;
    listeners.forEach((listener) => listener(state));
    await pass(0);
  }
}
const leave = () => goTo('inactive', 'background');
const comeBack = () => goTo('active');

/** Opens the app, as OutboxProvider does at launch. */
async function launch() {
  const opened = await openUserDatabase(USER);
  running = startOutbox(
    opened,
    createClient<paths>({ baseUrl: 'https://api.test', fetch: server.fetch }),
  );
  await pass(0);
}
/** The OS kills the app: no more timers or events, and the next launch opens the same file. */
function killedByTheOs() {
  jest.clearAllTimers();
  listeners.clear();
  running!.stop();
  running = null;
}
const add = (amountPaise: number) => running!.outbox.createEntry(spend(amountPaise, TODAY));
const saved = () => server.live().map((e) => e.fields.amountPaise);

beforeAll(() => loadDeviceId());
beforeEach(async () => {
  jest.useFakeTimers({ now: NOON });
  jest.spyOn(Math, 'random').mockReturnValue(0.999); // the longest waits
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.add(listener);
    return { remove: () => void listeners.delete(listener) } as never;
  });
  await resetPhones();
  server = fakeServer({ now: Date.now });
});
afterEach(() => {
  running?.stop();
  listeners.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('in the foreground', () => {
  it('syncs on coming back: sends what waited', async () => {
    await launch();
    server.always(() => 'network');
    add(10_000);
    await pass(3_000);
    await leave();
    await pass(HOUR);
    server.always();

    await comeBack();

    expect(saved()).toEqual([10_000]);
    expect(running!.outbox.status()).toMatchObject(EMPTY);
  });

  it('syncs every 15 minutes from launch, not only after the first return', async () => {
    await launch();
    const sent = server.requests.length;
    await pass(FOREGROUND_INTERVAL_MS);
    expect(server.requests.length).toBeGreaterThan(sent);
  });

  it('syncs once per 15 minutes, however often the app was left', async () => {
    await launch();
    for (let i = 0; i < 5; i += 1) {
      await leave();
      await comeBack();
    }
    const sent = server.requests.length;
    await pass(FOREGROUND_INTERVAL_MS);
    expect(server.requests.length - sent).toBe(1);
  });
});

describe('in the background', () => {
  it('asks for nothing, however long, even with a change that keeps failing', async () => {
    await launch();
    server.always(() => answer(500));
    add(10_000);
    await pass(3_000);
    await leave();
    const sent = server.requests.length;
    await pass(6 * HOUR);
    expect(server.requests).toHaveLength(sent);
  });

  it('a request under way when the app was left is saved, and its failure starts no retries', async () => {
    await launch();
    let give!: (response: Response) => void;
    const slow = new Promise<Response>((resolve) => (give = resolve));
    const real = server.fetch;
    let held = false;
    running!.stop();
    server.fetch = async (request) => {
      if (held || request.method !== 'POST') return real(request);
      held = true;
      return slow;
    };
    await launch();
    add(10_000);
    await pass(2_000);
    expect(held).toBe(true);
    await leave();
    give(answer(500));
    await pass(6 * HOUR);
    expect(saved()).toEqual([]);

    await comeBack();
    await pass(5 * MINUTE); // the back-off after a 500 still counts
    expect(saved()).toEqual([10_000]);
  });

  it('a change made just before leaving still gets its one try', async () => {
    await launch();
    add(10_000);
    await leave();
    await pass(2_000); // where the OS lets the app run that long
    expect(saved()).toEqual([10_000]);
  });

  it('the connection dropping and returning asks for nothing until the app is back', async () => {
    await launch();
    server.always(() => 'network');
    add(10_000);
    await pass(2_000);
    await leave();
    server.always();
    const connection = (addNetworkStateListener as jest.Mock).mock.lastCall![0];
    const sent = server.requests.length;
    connection({ isConnected: false, isInternetReachable: false });
    connection({ isConnected: true, isInternetReachable: true });
    await pass(HOUR);
    expect(server.requests).toHaveLength(sent);
    await comeBack();
    expect(saved()).toEqual([10_000]);
  });

  it('coming back doesn’t cut short a wait the server asked for', async () => {
    await launch();
    server.next(answer(503, { 'Retry-After': '600' }));
    add(10_000);
    await pass(2_000);
    await leave();
    await pass(MINUTE);
    const sent = server.requests.length;
    await comeBack();
    await pass(8 * MINUTE);
    expect(server.requests).toHaveLength(sent);
    await pass(MINUTE + 4_000); // and the back-off's own few seconds
    expect(saved()).toEqual([10_000]);
  });
});

describe('killed by the OS in the background', () => {
  it.each([
    ['nothing under way', undefined],
    ['a request the server never got', 'hang'],
    ['a request the server had saved', 'commit-then-hang'],
  ] as const)('opens again and saves each change once: %s', async (_, fault) => {
    await launch();
    add(10_000);
    if (fault) server.next(fault);
    else server.next('network');
    await pass(2_000);
    await leave();
    killedByTheOs();
    await pass(HOUR);

    await launch();

    expect(saved()).toEqual([10_000]);
    expect(server.entries.size).toBe(1);
    expect(running!.outbox.status()).toMatchObject(EMPTY);
  });

  it('started in the background (no screen), it waits for the foreground’s 15 minutes', async () => {
    AppState.currentState = 'background';
    await launch();
    const sent = server.requests.length;
    await pass(6 * HOUR);
    expect(server.requests).toHaveLength(sent);
    await comeBack();
    expect(server.requests.length).toBeGreaterThan(sent);
  });
});
