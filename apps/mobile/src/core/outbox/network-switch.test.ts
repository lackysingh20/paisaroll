/**
 * The phone changes networks while it syncs (offline-sync §11): Wi-Fi to mobile data, to nothing and
 * back, with a request on its way. The app's own wiring (`startOutbox`) hears what expo-network
 * says, and a request dies with the network it was sent on: at once, or only when it times out.
 */
import { addNetworkStateListener } from 'expo-network';
import createClient from 'openapi-fetch';

import type { paths } from '@/core/api';
import { loadDeviceId } from '@/core/api/device';
import { entries, openUserDatabase, outbox as outboxTable, type LocalDb } from '@/core/db';

import { startOutbox } from './OutboxProvider';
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
const GOAL = '0193a1b2-0000-7000-8000-000000000001';
const TIMEOUT = 15_000; // platform-fetch.ts
const FIRST_BACKOFF = 6_000; // up to 4 s, and the request itself
const EMPTY = { pending: 0, rejected: 0, stuck: 0 };

type Net = 'WIFI' | 'CELLULAR' | 'NONE';

let server: FakeServer;
let db: LocalDb;
let running: ReturnType<typeof startOutbox>;
let net: Net;
/** Goes up with every change of network: a request sent before it never gets its answer. */
let generation: number;
/** A request on a lost network fails at once, or hangs until it times out. */
let hangs: boolean;
/** On this network, but nothing gets through. */
let dead: boolean;

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** 400 ms to the server and 400 ms back. */
async function radio(request: Request): Promise<Response> {
  const sentOn = generation;
  const sentAt = Date.now();
  const lost = async (): Promise<never> => {
    if (hangs) await wait(sentAt + TIMEOUT - Date.now());
    throw new TypeError('Network request failed');
  };
  if (net === 'NONE') throw new TypeError('Network request failed');
  if (dead) return lost();
  await wait(400);
  if (generation !== sentOn) return lost();
  const reply = await server.fetch(request);
  await wait(400);
  return generation === sentOn ? reply : lost();
}

/** What expo-network tells every listener. */
const say = (type: Net) =>
  (addNetworkStateListener as jest.Mock).mock.calls.forEach(([listener]) =>
    listener({ type, isConnected: type !== 'NONE', isInternetReachable: type !== 'NONE' }),
  );
function switchTo(next: Net) {
  net = next;
  generation += 1;
  dead = false;
  say(next);
}

const add = (amountPaise: number) => running.outbox.createEntry(spend(amountPaise, TODAY));
const saved = () => server.live().map((e) => e.fields.amountPaise);

beforeAll(() => loadDeviceId());
beforeEach(async () => {
  jest.useFakeTimers({ now: NOON });
  jest.spyOn(Math, 'random').mockReturnValue(0.999); // the longest waits
  (addNetworkStateListener as jest.Mock).mockClear();
  await resetPhones();
  server = fakeServer({ now: Date.now });
  net = 'WIFI';
  generation = 0;
  hangs = false;
  dead = false;
  const opened = await openUserDatabase('0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f');
  db = opened.db;
  running = startOutbox(opened, createClient<paths>({ baseUrl: 'https://api.test', fetch: radio }));
  await pass(1_000);
  say('WIFI');
});
afterEach(() => {
  running.stop();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('Wi-Fi to mobile data', () => {
  it('sync waiting on a dead Wi-Fi goes at once on mobile data', async () => {
    dead = true;
    add(10_000);
    await pass(HOUR);
    expect(saved()).toEqual([]);

    switchTo('CELLULAR');
    await pass(2_000);

    expect(saved()).toEqual([10_000]);
    expect(running.outbox.status()).toMatchObject(EMPTY);
  });

  it.each([
    ['on its way to the server', 200],
    ['saved, with the answer on its way back', 600],
  ])('a request lost %s goes again soon after it gives up, and counts once', async (_, after) => {
    hangs = true;
    add(10_000);
    await pass(2_000 + after); // the 2 s after a change, then the request
    switchTo('CELLULAR');
    await pass(TIMEOUT + FIRST_BACKOFF);

    expect(saved()).toEqual([10_000]);
    expect(running.outbox.status()).toMatchObject(EMPTY);
  });

  it('news of the same network never cuts a back-off short', async () => {
    // Android tells of every change in signal or speed.
    dead = true;
    add(10_000);
    await pass(5 * MINUTE);
    const attempts = () => db.select().from(outboxTable).get()!.attempts;
    const sent = attempts();
    for (let i = 0; i < 50; i += 1) {
      say('WIFI');
      await pass(10);
    }
    expect(attempts()).toBe(sent);
  });

  it('nor does a switch end a wait the server asked for', async () => {
    server.next(answer(503, { 'Retry-After': '600' }));
    add(10_000);
    await pass(3_000);
    const sent = server.requests.length;
    switchTo('CELLULAR');
    await pass(9 * MINUTE);
    expect(server.requests).toHaveLength(sent);
    await pass(MINUTE + 2_000);
    expect(saved()).toEqual([10_000]);
  });

  it('with nothing waiting, a switch asks for nothing', async () => {
    const sent = server.requests.length;
    switchTo('CELLULAR');
    switchTo('WIFI');
    await pass(2_000);
    expect(server.requests).toHaveLength(sent);
  });
});

it('to nothing and back in the middle of 300 changes: each saved once, in order', async () => {
  hangs = true;
  for (let i = 1; i <= 300; i += 1) add(i * 100);
  await pass(2_600); // the first batch is saved, its answer on the way
  switchTo('NONE');
  await pass(20_000);
  expect(running.outbox.status().pending).toBe(300);
  switchTo('CELLULAR');
  await pass(1_000); // the second batch is on its way
  switchTo('WIFI');
  await pass(20_000);

  expect(saved()).toEqual(Array.from({ length: 300 }, (_, i) => (i + 1) * 100));
  expect(server.live().every((e) => e.version === 1)).toBe(true);
  expect(running.outbox.status()).toMatchObject(EMPTY);
});

it('a goal deposit lost with the Wi-Fi after the server saved it is added once', async () => {
  hangs = true;
  running.outbox.queueDeposit({
    ...{ id: 'deposit-1', goalId: GOAL, amountPaise: 50_000 },
    ...{ depositDate: TODAY, recordedAt: Date.now() },
  });
  await pass(2_600);
  expect(server.deposits.size).toBe(1);
  switchTo('CELLULAR');
  await pass(TIMEOUT + FIRST_BACKOFF);
  expect(server.deposits.size).toBe(1);
  expect(running.outbox.queuedDeposits()).toEqual([]);
});

/** Small seeded generator (mulberry32), so a failure can be run again. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

it.each([1, 2, 3, 4, 5])('any order of changes and switches, seed %i', async (seed) => {
  const random = seeded(seed);
  const pick = <T>(of: readonly T[]) => of[Math.floor(random() * of.length)]!;
  const model = new Map<string, number>();
  let deposits = 0;
  for (let step = 0; step < 400; step += 1) {
    const what = random();
    const ids = [...model.keys()];
    if (what < 0.35) {
      const amount = 100 + step;
      model.set(add(amount).id, amount);
    } else if (what < 0.5 && ids.length) {
      const id = pick(ids);
      running.outbox.updateEntry(id, { amountPaise: 50_000 + step });
      model.set(id, 50_000 + step);
    } else if (what < 0.6 && ids.length) {
      const id = pick(ids);
      running.outbox.deleteEntry(id);
      model.delete(id);
    } else if (what < 0.65) {
      deposits += 1;
      running.outbox.queueDeposit({
        ...{ id: `deposit-${step}`, goalId: GOAL, amountPaise: 1_000 },
        ...{ depositDate: TODAY, recordedAt: Date.now() },
      });
    } else {
      hangs = random() < 0.5;
      switchTo(pick(['WIFI', 'CELLULAR', 'NONE'] as const));
      if (net !== 'NONE') dead = random() < 0.2;
    }
    await pass(Math.floor(random() * 4_000));
  }
  if (net === 'NONE' || dead) switchTo(net === 'WIFI' ? 'CELLULAR' : 'WIFI');
  await pass(MINUTE);

  const byId = (rows: [string, number][]) => rows.sort(([a], [b]) => a.localeCompare(b));
  const wanted = byId([...model]);
  expect(byId(server.live().map((e) => [e.id, e.fields.amountPaise as number]))).toEqual(wanted);
  const onPhone = db.select().from(entries).all();
  expect(byId(onPhone.filter((e) => !e.deleted).map((e) => [e.id, e.amountPaise]))).toEqual(wanted);
  expect(onPhone.filter((e) => e.syncState !== 'synced')).toEqual([]);
  expect(running.outbox.status()).toMatchObject(EMPTY);
  expect(server.deposits.size).toBe(deposits);
  expect(running.outbox.queuedDeposits()).toEqual([]);
});
