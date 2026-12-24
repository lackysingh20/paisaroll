/** Goal deposits in the outbox (conflict-log 103): queued offline, sent in order, never doubled. */
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';
import createClient from 'openapi-fetch';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import type { paths } from '@/core/api';
import { DB_KEY, openUserDatabase, type LocalDb } from '@/core/db';

import { createOutboxStore, type OutboxStore } from './store';
import { BACKOFF_CAP_MS, createSyncEngine, POISON_AFTER, type SyncEngine } from './sync';

const { testing } = ExpoSQLite as unknown as SqliteMock;

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const PHONE = '0193a1b2-0000-7000-8000-000000000001';
const TRIP = '0193a1b2-0000-7000-8000-000000000002';
const KEYS = [1, 2, 3].map((n) => `0193a1b2-0000-4000-8000-00000000000${n}`) as [
  string,
  string,
  string,
];
const START = Date.parse('2026-12-05T08:00:00.000Z');
const MINUTE = 60_000;

type Fault = 'network' | 'commit-then-drop' | 'commit-then-hang' | Response;
interface Sent {
  goalId: string;
  key: string;
  body: Record<string, unknown>;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const refused = (status: number, code: string) => () =>
  json(status, { error: { code, message: 'No', requestId: 'r' } });

let db: LocalDb;
let close: () => void;
let clock: number;
let store: OutboxStore;
let engine: SyncEngine;
let onStuck: jest.Mock;
let onMilestone: jest.Mock;
/** Every deposit request, in order; `calls` is every request. */
let sent: Sent[];
let calls: string[];
/** The server's deposits by idempotency key. */
let stored: Map<string, number>;
let faults: (() => Fault)[];
let onHang: () => void;
let offline: boolean;

async function server(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname;
  calls.push(`${request.method} ${path}`);
  if (offline) throw new TypeError('Network request failed');
  if (path === '/entries' && request.method === 'GET')
    return json(200, { changes: [], nextCursor: 'c1:0', hasMore: false, syncEpoch: 1 });
  const body = await request.json();
  if (path === '/entries') {
    const results = body.events.map((e: { eventId: string; entityId: string }, i: number) => ({
      eventId: e.eventId,
      status: 'applied',
      entity: { id: e.entityId, version: 1, changeSeq: i + 1 },
    }));
    return json(200, { serverTime: '', results, authoritative: { streak: {}, coins: {} } });
  }
  const goalId = path.split('/')[2]!;
  const key = request.headers.get('idempotency-key')!;
  sent.push({ goalId, key, body });
  const fault = faults.shift()?.();
  if (fault === 'network') throw new TypeError('Network request failed');
  if (fault instanceof Response) return fault;
  stored.set(key, body.amountPaise);
  if (fault === 'commit-then-drop') throw new TypeError('Network request failed');
  if (fault === 'commit-then-hang') {
    onHang();
    return new Promise(() => undefined);
  }
  const savedPaise = [...stored.values()].reduce((a, b) => a + b, 0);
  return json(201, {
    deposit: { id: 'd', amountPaise: body.amountPaise, depositDate: body.depositDate },
    goal: { id: goalId, savedPaise },
    milestonesCrossed: [],
    coinsAwarded: 0,
    levelChange: null,
  });
}

function newEngine() {
  return createSyncEngine({
    db,
    api: createClient<paths>({ baseUrl: 'https://api.test', fetch: server }),
    store,
    deviceId: () => 'device',
    now: () => clock,
    random: () => 0.5,
    onStuck,
    onMilestone,
  });
}

const queue = (id: string, amountPaise: number, goalId = PHONE) =>
  store.queueDeposit({
    id,
    goalId,
    amountPaise,
    depositDate: '2026-12-05',
    recordedAt: clock,
  });
const states = () => store.queuedDeposits().map((d) => [d.id, d.syncState]);

beforeEach(async () => {
  testing.reset();
  await SecureStore.deleteItemAsync(DB_KEY);
  ({ db, close } = await openUserDatabase(USER));
  clock = START;
  sent = [];
  calls = [];
  stored = new Map();
  faults = [];
  offline = false;
  onStuck = jest.fn();
  onMilestone = jest.fn();
  store = createOutboxStore(db, { now: () => clock });
  engine = newEngine();
});
afterEach(() => close());

describe('goal deposits in the outbox', () => {
  it('queued while offline: pending, counted as unsynced, and still there after a relaunch', async () => {
    offline = true;
    queue(KEYS[0], 50_000);
    expect((await engine.sync()).state).toBe('waiting');
    expect(sent).toEqual([]);
    store = createOutboxStore(db, { now: () => clock });
    expect(store.queuedDeposits()).toEqual([
      {
        id: KEYS[0],
        goalId: PHONE,
        amountPaise: 50_000,
        depositDate: '2026-12-05',
        recordedAt: START,
        syncState: 'pending',
        rejectCode: null,
      },
    ]);
    expect(store.status()).toMatchObject({ pending: 1, oldestPendingAt: START });
  });

  it('sent oldest first, after the entries and before the pull', async () => {
    queue(KEYS[0], 50_000);
    queue(KEYS[1], 10_000, TRIP);
    store.createEntry({
      type: 'expense',
      amountPaise: 24_000,
      category: 'food',
      entryDate: '2026-12-05',
      source: 'manual',
    });
    queue(KEYS[2], 20_000);
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(calls).toEqual([
      'POST /entries',
      `POST /goals/${PHONE}/deposits`,
      `POST /goals/${TRIP}/deposits`,
      `POST /goals/${PHONE}/deposits`,
      'GET /entries',
    ]);
    expect(sent.map((s) => s.key)).toEqual(KEYS);
    expect(store.queuedDeposits()).toEqual([]);
    expect(store.status().pending).toBe(0);
  });

  it('carries the time it was saved and the time it is sent (conflict-log 95)', async () => {
    queue(KEYS[0], 50_000);
    clock += 10 * MINUTE;
    await engine.sync();
    expect(sent[0]!.body).toEqual({
      direction: 'deposit',
      amountPaise: 50_000,
      depositDate: '2026-12-05',
      recordedAt: new Date(START).toISOString(),
      clientTime: new Date(START + 10 * MINUTE).toISOString(),
    });
  });

  it('retried after a failure, in order: the second waits for the first', async () => {
    queue(KEYS[0], 50_000);
    queue(KEYS[1], 10_000);
    faults = [() => 'network', () => json(503, {}, { 'Retry-After': '60' })];
    expect((await engine.sync()).state).toBe('waiting');
    clock += BACKOFF_CAP_MS;
    expect(await engine.sync()).toEqual({ state: 'waiting', retryAt: clock + MINUTE + 4_000 });
    expect(states()).toEqual([
      [KEYS[0], 'pending'],
      [KEYS[1], 'pending'],
    ]);
    clock += MINUTE + 4_000;
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(sent.map((s) => s.key)).toEqual([KEYS[0], KEYS[0], KEYS[0], KEYS[1]]);
  });

  it('answer lost after the server saved it: the retry has the same key, so it counts once', async () => {
    queue(KEYS[0], 50_000);
    faults = [() => 'commit-then-drop'];
    await engine.sync();
    expect(states()).toEqual([[KEYS[0], 'pending']]);
    clock += BACKOFF_CAP_MS;
    await engine.sync();
    expect(sent.map((s) => s.key)).toEqual([KEYS[0], KEYS[0]]);
    expect(sent[1]!.body.recordedAt).toBe(sent[0]!.body.recordedAt);
    expect([...stored]).toEqual([[KEYS[0], 50_000]]);
    expect(store.queuedDeposits()).toEqual([]);
  });

  it('app killed while sending: sent again at launch with the same key', async () => {
    queue(KEYS[0], 50_000);
    const hung = new Promise<void>((resolve) => (onHang = resolve));
    faults = [() => 'commit-then-hang'];
    void engine.sync();
    await hung;
    engine = newEngine();
    engine.recover();
    await engine.sync();
    expect(sent.map((s) => s.key)).toEqual([KEYS[0], KEYS[0]]);
    expect(stored.size).toBe(1);
  });

  it('queued twice with one key: one deposit', async () => {
    queue(KEYS[0], 50_000);
    queue(KEYS[0], 50_000);
    await engine.sync();
    expect(sent).toHaveLength(1);
  });

  describe('a milestone it crosses is shown in the app (owner, 2026-12-23; CL 95)', () => {
    const crossing = (milestonesCrossed: number[], coinsAwarded: number) => () =>
      json(201, {
        deposit: { id: 'd', amountPaise: 50_000, depositDate: '2026-12-05' },
        goal: { id: PHONE, name: 'New phone', savedPaise: 50_000 },
        milestonesCrossed,
        coinsAwarded,
        levelChange: null,
      });

    it('synced within 5 minutes: the highest milestone, the coins and the goal name', async () => {
      faults = [crossing([25, 50], 25)];
      queue(KEYS[0], 50_000);
      clock += 4 * MINUTE;
      await engine.sync();
      expect(onMilestone).toHaveBeenCalledTimes(1);
      expect(onMilestone).toHaveBeenCalledWith({ milestone: 50, coins: 25, name: 'New phone' });
    });

    it('none when it crosses no milestone', async () => {
      queue(KEYS[0], 50_000);
      await engine.sync();
      expect(onMilestone).not.toHaveBeenCalled();
    });

    it('sent at 4:59 and answered at 5:01: shown in the app, since the server sends no N15', async () => {
      // The server's CL 95 check reads the time the request was sent (clientTime); the app must
      // read the same instant, or a deposit near 5 minutes gets neither the push nor the sheet.
      faults = [
        () => {
          clock += 2_000;
          return crossing([25], 0)();
        },
      ];
      queue(KEYS[0], 50_000);
      const recordedAt = clock;
      clock += 5 * MINUTE - 1_000;
      await engine.sync();
      expect(Date.parse(String(sent[0]!.body.clientTime)) - recordedAt).toBe(5 * MINUTE - 1_000);
      expect(onMilestone).toHaveBeenCalledTimes(1);
    });

    it('none after 5 minutes: the server sends N15 for a background deposit instead', async () => {
      faults = [crossing([25], 0)];
      queue(KEYS[0], 50_000);
      clock += 6 * MINUTE;
      await engine.sync();
      expect(onMilestone).not.toHaveBeenCalled();
    });
  });

  it('once synced, the saved goals have the server’s new amount', async () => {
    store.saveSnapshot('goals', [
      { id: TRIP, savedPaise: 5 },
      { id: PHONE, savedPaise: 0 },
    ]);
    queue(KEYS[0], 50_000);
    await engine.sync();
    expect(store.snapshot('goals')!.value).toEqual([
      { id: TRIP, savedPaise: 5 },
      { id: PHONE, savedPaise: 50_000 },
    ]);
  });

  it('refused: kept with the reason until removed; the next one still goes', async () => {
    queue(KEYS[0], 50_000);
    queue(KEYS[1], 10_000);
    faults = [refused(409, 'cycle_closed')];
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(store.queuedDeposits()).toMatchObject([
      { id: KEYS[0], syncState: 'rejected', rejectCode: 'cycle_closed' },
    ]);
    expect([...stored.keys()]).toEqual([KEYS[1]]);
    store.removeDeposit(KEYS[0]);
    expect(store.queuedDeposits()).toEqual([]);
  });

  it('a waiting deposit can’t be removed: the server may already have it', () => {
    queue(KEYS[0], 50_000);
    store.removeDeposit(KEYS[0]);
    expect(states()).toEqual([[KEYS[0], 'pending']]);
  });

  it('repeated server errors set it aside; other goals go on, and it is tried at the next launch', async () => {
    queue(KEYS[0], 50_000);
    queue(KEYS[1], 10_000, TRIP);
    faults = Array.from({ length: POISON_AFTER }, () => refused(500, 'internal_error'));
    for (let i = 0; i < POISON_AFTER; i++) {
      await engine.sync();
      clock += BACKOFF_CAP_MS;
    }
    expect(onStuck).toHaveBeenCalledWith('http_500');
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect([...stored.keys()]).toEqual([KEYS[1]]);
    expect(states()).toEqual([[KEYS[0], 'pending']]);
    expect(store.status()).toMatchObject({ pending: 0, stuck: 1 });
    engine.recover();
    await engine.sync();
    expect([...stored.keys()]).toEqual([KEYS[1], KEYS[0]]);
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'device_mismatch'],
  ])('%i stops sync and keeps the deposit', async (status, reason) => {
    queue(KEYS[0], 50_000);
    faults = [refused(status, 'x')];
    expect(await engine.sync()).toEqual({ state: 'stopped', reason });
    expect(states()).toEqual([[KEYS[0], 'pending']]);
  });
});
