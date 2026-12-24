import { eq } from 'drizzle-orm';
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';
import createClient from 'openapi-fetch';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import type { ApiClient, components, paths } from '@/core/api';
import { DB_KEY, entries, openUserDatabase, outbox, syncMeta, type LocalDb } from '@/core/db';

import { createOutboxStore, type OutboxStore } from './store';
import { BACKOFF_CAP_MS, createSyncEngine, POISON_AFTER, type SyncEngine } from './sync';
import type { NewEntry } from './types';

// The __mocks__ stand-in, with its test helpers.
const { testing } = ExpoSQLite as unknown as SqliteMock;

type SyncEvent = components['schemas']['SyncEvent'];
type PushResult = components['schemas']['PushResult'];

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const DEVICE = '0193a1b2-7c1a-7b3e-9f00-00000000d001';
const BASE = 'https://api.test';
const START = Date.parse('2026-12-05T08:00:00.000Z');

const spend = (amountPaise: number, entryDate = '2026-12-05'): NewEntry => ({
  type: 'expense',
  amountPaise,
  category: 'food',
  entryDate,
  source: 'manual',
});

interface ServerRow {
  id: string;
  version: number;
  changeSeq: number;
  deleted: boolean;
  fields: Record<string, unknown>;
}

type Override = (req: { method: string; path: string; events: SyncEvent[] }) =>
  | Response
  | 'network'
  | 'commit-then-drop'
  /** The server commits, and the app is killed before the answer arrives. */
  | 'commit-then-hang'
  | undefined;

/** A stand-in for WS6's /entries (offline-sync §6–§8, §13), in memory. */
function fakeServer() {
  const rows = new Map<string, ServerRow>();
  const outcomes = new Map<string, PushResult>();
  const pushes: SyncEvent[][] = [];
  const bodies: Record<string, unknown>[] = [];
  const pulls: (string | null)[] = [];
  const overrides: Override[] = [];
  let seq = 0;
  let epoch = 1;
  let poison: string | null = null;
  /** The first-sync window the server states on pages pulled without a cursor (§7). */
  let window: string | null = null;
  let onHang: (() => void) | undefined;

  function apply(event: SyncEvent): PushResult {
    const seen = outcomes.get(event.eventId);
    if (seen) return seen.status === 'applied' ? { ...seen, status: 'duplicate' } : seen;
    const row = rows.get(event.entityId);
    let result: PushResult;
    if (event.op === 'entry.create') {
      if (row) result = { eventId: event.eventId, status: 'rejected', code: 'id_conflict' };
      else if (event.payload.amountPaise < 100) {
        result = { eventId: event.eventId, status: 'rejected', code: 'invalid_entry' };
      } else {
        const created = { id: event.entityId, version: 1, changeSeq: ++seq, deleted: false };
        rows.set(event.entityId, { ...created, fields: { ...event.payload } });
        result = { eventId: event.eventId, status: 'applied', entity: created };
      }
    } else if (event.op === 'day.no_spend') {
      const marker = { id: event.entityId, version: 1, changeSeq: ++seq };
      result = { eventId: event.eventId, status: 'applied', entity: marker };
    } else if (!row) {
      result = { eventId: event.eventId, status: 'rejected', code: 'invalid_entry' };
    } else if (row.deleted) {
      result = { eventId: event.eventId, status: 'gone' };
    } else {
      if (event.op === 'entry.update') Object.assign(row.fields, event.payload);
      else row.deleted = true;
      row.version += 1;
      row.changeSeq = ++seq;
      const { id, version, changeSeq } = row;
      result = { eventId: event.eventId, status: 'applied', entity: { id, version, changeSeq } };
    }
    outcomes.set(event.eventId, result);
    return result;
  }

  function change(row: ServerRow) {
    const { id, version, changeSeq } = row;
    if (row.deleted) return { id, version, changeSeq, deleted: true };
    return {
      id,
      version,
      changeSeq,
      deleted: false,
      type: row.fields.type,
      amountPaise: row.fields.amountPaise,
      category: row.fields.category ?? null,
      incomeKind: row.fields.incomeKind ?? null,
      note: row.fields.note ?? null,
      entryDate: row.fields.entryDate,
      source: row.fields.source,
      occurredAt: '2026-12-05T08:00:00.000Z',
      goalId: null,
      billId: null,
    };
  }

  const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });

  async function fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? await request.json() : undefined;
    const events: SyncEvent[] = body?.events ?? [];
    const override = overrides.shift()?.({ method: request.method, path: url.pathname, events });
    if (override === 'network') throw new TypeError('Network request failed');
    if (override instanceof Response) return override;

    if (request.method === 'POST') {
      pushes.push(events);
      bodies.push(body);
      if (poison && events.some((e) => e.eventId === poison)) {
        return json(500, { error: { code: 'internal', message: 'boom' } });
      }
      const results = events.map(apply);
      if (override === 'commit-then-drop') throw new TypeError('Network request failed');
      if (override === 'commit-then-hang') {
        onHang?.();
        return new Promise<Response>(() => undefined);
      }
      return json(200, {
        serverTime: new Date().toISOString(),
        results,
        authoritative: {
          streak: { current: 3, best: 5, freezesHeld: 0, todayLogged: true, lastLoggedDay: null },
          coins: { balance: 40, nextExpiry: null },
        },
      });
    }

    const cursor = url.searchParams.get('cursor');
    pulls.push(cursor);
    const [cursorEpoch, after] = cursor ? cursor.slice(1).split(':').map(Number) : [epoch, 0];
    if (cursorEpoch !== epoch) {
      return json(410, { error: { code: 'cursor_expired', message: 'Resync' } });
    }
    const limit = Number(url.searchParams.get('limit') ?? 500);
    const newer = [...rows.values()]
      .filter((r) => r.changeSeq > after!)
      .sort((a, b) => a.changeSeq - b.changeSeq);
    const page = newer.slice(0, limit);
    const last = page.at(-1)?.changeSeq ?? after;
    return json(200, {
      changes: page.map(change),
      nextCursor: `c${epoch}:${last}`,
      hasMore: newer.length > limit,
      syncEpoch: epoch,
      windowStart: cursor ? null : window,
    });
  }

  return {
    fetch: jest.fn(fetch),
    rows,
    pushes,
    bodies,
    pulls,
    next: (override: Override) => overrides.push(override),
    /** Resolves when a request reaches a 'commit-then-hang' fault. */
    hung: () => new Promise<void>((resolve) => (onHang = resolve)),
    /** Drops faults no request used (e.g. sync was still backing off). */
    clearFaults: () => void overrides.splice(0),
    poison: (eventId: string | null) => {
      poison = eventId;
    },
    /** A salary credit, made by a server job. */
    addSalary(id: string, entryDate: string) {
      const fields = { type: 'salary', amountPaise: 5_000_000, entryDate, source: 'system' };
      rows.set(id, { id, version: 1, changeSeq: ++seq, deleted: false, fields });
    },
    /** A point-in-time restore: the server forgets `lost`, and the epoch goes up (§13). */
    restore(lost: string[], undelete: string[] = []) {
      for (const id of lost) rows.delete(id);
      for (const id of undelete) rows.get(id)!.deleted = false;
      epoch += 1;
    },
    live: () => [...rows.values()].filter((r) => !r.deleted),
    /** Sets the first-sync window (offline-sync §7) the server states from now on. */
    setWindow: (date: string | null) => {
      window = date;
    },
  };
}

let db: LocalDb;
let close: () => void;
let clock: number;
let server: ReturnType<typeof fakeServer>;
let store: OutboxStore;
let engine: SyncEngine;
let onStuck: jest.Mock;

function newEngine() {
  const api: ApiClient = createClient<paths>({ baseUrl: BASE, fetch: server.fetch });
  return createSyncEngine({
    db,
    api,
    store,
    deviceId: () => DEVICE,
    now: () => clock,
    random: () => 0.5,
    onStuck,
  });
}

beforeEach(async () => {
  testing.reset();
  await SecureStore.deleteItemAsync(DB_KEY);
  ({ db, close } = await openUserDatabase(USER));
  clock = START;
  server = fakeServer();
  onStuck = jest.fn();
  store = createOutboxStore(db, { now: () => clock });
  engine = newEngine();
});
afterEach(() => close());

const statuses = () =>
  db
    .select({ op: outbox.op, status: outbox.status })
    .from(outbox)
    .orderBy(outbox.seq)
    .all()
    .map((e) => e.status);

describe('sync engine: push', () => {
  it('sends queued events oldest first in one batch, then marks them synced', async () => {
    const a = store.createEntry(spend(24000));
    clock += 1000;
    const b = store.createEntry(spend(5000));
    store.updateEntry(a.id, { amountPaise: 25000 }); // folded into a's create
    store.markNoSpend('2026-12-04');

    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(server.pushes).toHaveLength(1);
    expect(server.pushes[0]!.map((e) => [e.op, e.entityId])).toEqual([
      ['entry.create', a.id],
      ['entry.create', b.id],
      ['day.no_spend', expect.any(String)],
    ]);
    expect(server.bodies[0]).toMatchObject({
      deviceId: DEVICE,
      clientTime: new Date(START + 1000).toISOString(),
      outboxOldestAgeSec: 1,
    });
    expect(server.rows.get(a.id)!.fields.amountPaise).toBe(25000);
    expect(store.getEntry(a.id)!.syncState).toBe('synced');
    expect(statuses()).toEqual(['acked', 'acked', 'acked']);
    expect(store.status()).toMatchObject({ pending: 0, lastSyncedAt: START + 1000 });
    expect(store.snapshot('streak')!.value).toMatchObject({ current: 3 });
    expect(store.snapshot('coins')!.value).toEqual({ balance: 40, nextExpiry: null });
  });

  it('a "No spend today" mark is pending until the server has it, also after a lost answer', async () => {
    store.markNoSpend('2026-12-05');
    server.next(() => 'commit-then-drop');
    await engine.sync();
    expect(store.noSpendSyncState('2026-12-05')).toBe('pending');
    clock += BACKOFF_CAP_MS;
    await engine.sync();
    expect(store.noSpendSyncState('2026-12-05')).toBe('synced');
  });

  it('response lost after the server committed: the retry is a duplicate, one row (scenario 1)', async () => {
    const { id } = store.createEntry(spend(24000));
    server.next(() => 'commit-then-drop');
    expect((await engine.sync()).state).toBe('waiting');
    expect(store.getEntry(id)!.syncState).toBe('pending');
    expect(statuses()).toEqual(['queued']);

    clock += BACKOFF_CAP_MS;
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(server.pushes.map((p) => p[0]!.eventId)).toEqual([
      server.pushes[0]![0]!.eventId,
      server.pushes[0]![0]!.eventId, // same idempotency key
    ]);
    expect(server.rows.size).toBe(1);
    expect(store.getEntry(id)!.syncState).toBe('synced');
  });

  it('app killed between send and acknowledgement: resent on launch, one row (scenario 2)', async () => {
    store.createEntry(spend(24000));
    db.update(outbox).set({ status: 'inflight', attempts: 1 }).run(); // killed mid-request
    const relaunched = newEngine();
    relaunched.recover();
    expect(await relaunched.sync()).toEqual({ state: 'done' });
    expect(server.rows.size).toBe(1);
  });

  it('one invalid event in a batch: the rest apply, it is shown as rejected (scenario 18)', async () => {
    const good = Array.from({ length: 19 }, () => store.createEntry(spend(1000)));
    const bad = store.createEntry(spend(50));
    await engine.sync();
    expect(server.live()).toHaveLength(19);
    expect(good.every((e) => store.getEntry(e.id)!.syncState === 'synced')).toBe(true);
    expect(store.getEntry(bad.id)).toMatchObject({
      syncState: 'rejected',
      rejectCode: 'invalid_entry',
    });
    expect(store.status()).toMatchObject({ pending: 0, rejected: 1 });
  });

  it('an update after a server delete comes back gone: the entry is deleted here (scenario 5)', async () => {
    const { id } = store.createEntry(spend(24000));
    await engine.sync();
    server.rows.get(id)!.deleted = true; // deleted on the server meanwhile
    store.updateEntry(id, { amountPaise: 1000 });
    await engine.sync();
    expect(store.getEntry(id)).toBeUndefined();
    expect(statuses().at(-1)).toBe('acked');
  });

  it('an entry stays pending while a later edit is unsent, even after its create is acknowledged', async () => {
    const { id } = store.createEntry(spend(1000));
    server.next(() => 'network');
    await engine.sync(); // the create was sent once, so the edit can't fold into it
    store.updateEntry(id, { amountPaise: 2000 });
    server.next(() => new Response('{}', { status: 413 })); // split: the create goes alone
    server.next(() => undefined);
    server.next(() => 'network'); // the edit's request fails
    clock += BACKOFF_CAP_MS;
    expect((await engine.sync()).state).toBe('waiting');
    expect(server.rows.get(id)!.version).toBe(1);
    expect(store.getEntry(id)).toMatchObject({ amountPaise: 2000, syncState: 'pending' });
  });

  it('1,000 queued events go in batches of at most 100, in order (scenario 17)', async () => {
    const made = Array.from({ length: 1000 }, (_, i) => store.createEntry(spend(100 + i)));
    await engine.sync();
    expect(server.pushes.map((p) => p.length)).toEqual(Array(10).fill(100));
    expect(server.pushes.flat().map((e) => e.entityId)).toEqual(made.map((e) => e.id));
  });

  it('413 halves the batch', async () => {
    Array.from({ length: 8 }, () => store.createEntry(spend(1000)));
    server.next(() => new Response('{}', { status: 413 }));
    await engine.sync();
    expect(server.pushes.map((p) => p.length)).toEqual([4, 4]);
  });

  it('429 with Retry-After: waits as told (scenario 20)', async () => {
    store.createEntry(spend(1000));
    server.next(() => new Response('{}', { status: 429, headers: { 'Retry-After': '30' } }));
    expect(await engine.sync()).toEqual({ state: 'waiting', retryAt: START + 32_000 }); // 30 s, and half of 4
    clock += 31_000;
    expect((await engine.sync()).state).toBe('waiting');
    expect(server.fetch).toHaveBeenCalledTimes(1);
    clock += 1_000;
    expect(await engine.sync()).toEqual({ state: 'done' });
  });

  it('backs off with full jitter, capped at 5 minutes, and resets after a success', async () => {
    store.createEntry(spend(1000));
    const waits: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      server.next(() => 'network');
      const outcome = await engine.sync();
      if (outcome.state !== 'waiting') throw new Error('expected to wait');
      waits.push(outcome.retryAt - clock);
      clock = outcome.retryAt;
    }
    // random() = 0.5: half of min(5 min, 2 s × 2^attempt)
    expect(waits).toEqual([2000, 4000, 8000, 16000, 32000, 64000, 128000, 150000, 150000, 150000]);
    expect(await engine.sync()).toEqual({ state: 'done' });
    store.createEntry(spend(1000));
    server.next(() => 'network');
    const after = await engine.sync();
    expect(after.state === 'waiting' && after.retryAt - clock).toBe(2000);
  });

  it('isolates a poison event as stuck and carries on with the others (scenario 19)', async () => {
    const before = store.createEntry(spend(1000));
    const poison = store.createEntry(spend(2000));
    const after = store.createEntry(spend(3000));
    const poisonEvent = db.select().from(outbox).where(eq(outbox.entityId, poison.id)).get()!;
    server.poison(poisonEvent.eventId);

    for (let i = 0; i < 40 && store.status().pending > 0; i += 1) {
      const outcome = await engine.sync();
      if (outcome.state === 'waiting') clock = outcome.retryAt;
    }
    expect(store.getEntry(before.id)!.syncState).toBe('synced');
    expect(store.getEntry(after.id)!.syncState).toBe('synced');
    expect(store.getEntry(poison.id)!.syncState).toBe('pending');
    expect(store.status()).toMatchObject({ pending: 0, stuck: 1 });
    expect(onStuck).toHaveBeenCalledWith('http_500');
    // It took POISON_AFTER failures at each split: [3] → [2] → [1].
    const failed = server.pushes.filter((p) => p.some((e) => e.eventId === poisonEvent.eventId));
    expect(failed.map((p) => p.length)).toEqual([
      ...Array(POISON_AFTER).fill(3),
      ...Array(POISON_AFTER).fill(2),
      ...Array(POISON_AFTER).fill(1),
    ]);

    // Later edits to the stuck entry wait behind it; the next launch tries it again.
    store.updateEntry(poison.id, { amountPaise: 2500 });
    await engine.sync();
    expect(server.pushes.flat().filter((e) => e.op === 'entry.update')).toEqual([]);
    server.poison(null);
    engine.recover();
    clock += BACKOFF_CAP_MS;
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(server.rows.get(poison.id)!.fields.amountPaise).toBe(2500);
  });

  it('a revoked session stops sync and keeps the events (scenario 15)', async () => {
    Array.from({ length: 3 }, () => store.createEntry(spend(1000)));
    server.next(() => new Response('{}', { status: 401 }));
    expect(await engine.sync()).toEqual({ state: 'stopped', reason: 'unauthorized' });
    expect(statuses()).toEqual(['queued', 'queued', 'queued']);
    server.next(() => new Response('{}', { status: 403 }));
    expect(await engine.sync()).toEqual({ state: 'stopped', reason: 'device_mismatch' });
  });

  it('runs one loop at a time; a call during a run gets one more run', async () => {
    store.createEntry(spend(1000));
    const first = engine.sync();
    store.createEntry(spend(2000));
    const second = engine.sync();
    expect(second).toBe(first);
    await first;
    expect(server.pushes.map((p) => p.length)).toEqual([1, 1]);
    expect(store.status().pending).toBe(0);
  });
});

describe('sync engine: pull', () => {
  it('pulls server-made entries after pushing, and keeps the cursor', async () => {
    server.addSalary('0193a8f2-0000-7000-8000-00000000aaaa', '2026-12-01');
    await engine.sync();
    expect(store.getEntry('0193a8f2-0000-7000-8000-00000000aaaa')).toMatchObject({
      type: 'salary',
      amountPaise: 5_000_000,
      source: 'system',
      syncState: 'synced',
    });
    const meta = db.select().from(syncMeta).get()!;
    expect(meta).toMatchObject({ pullCursor: 'c1:1', syncEpoch: 1, lastPullOkAt: START });
    await engine.sync();
    expect(server.pulls).toEqual([null, 'c1:1']);
  });

  it('pages until hasMore is false', async () => {
    for (let i = 0; i < 1203; i += 1) {
      server.addSalary(`0193a8f2-0000-7000-8000-${String(i).padStart(12, '0')}`, '2026-12-01');
    }
    await engine.sync();
    expect(server.pulls).toEqual([null, 'c1:500', 'c1:1000']);
    expect(db.select().from(entries).all()).toHaveLength(1203);
  });

  it('a pull never overwrites an edit that is still waiting to be pushed', async () => {
    const { id } = store.createEntry(spend(1000));
    await engine.sync();
    store.updateEntry(id, { amountPaise: 2000 });
    // The edit can't go yet (isolated as stuck), while the server changed the entry meanwhile.
    db.update(outbox).set({ status: 'stuck' }).where(eq(outbox.op, 'entry.update')).run();
    Object.assign(server.rows.get(id)!, { version: 2, changeSeq: 50 });
    server.rows.get(id)!.fields.note = 'from the server';
    expect(await engine.sync()).toEqual({ state: 'done' });
    expect(server.pulls).toHaveLength(2); // the pull ran and brought the change
    expect(store.getEntry(id)).toMatchObject({ amountPaise: 2000, note: null });
  });
});

describe('sync engine: resync (410)', () => {
  it('after a restore, re-pushes what the server lost and deletes it still shows (scenarios 12–13)', async () => {
    const kept = store.createEntry(spend(1000, '2026-12-02'));
    const lost = store.createEntry(spend(2000, '2026-12-03'));
    const deleted = store.createEntry(spend(3000, '2026-12-04'));
    await engine.sync();
    store.deleteEntry(deleted.id);
    await engine.sync();
    expect(server.rows.get(deleted.id)!.deleted).toBe(true);

    server.restore([lost.id], [deleted.id]);
    await engine.sync();

    // The old cursor got 410, so everything was pulled again from the start.
    expect(server.pulls.slice(-2)).toEqual(['c1:4', null]);
    expect(
      server
        .live()
        .map((r) => r.id)
        .sort(),
    ).toEqual([kept.id, lost.id].sort());
    expect(server.rows.get(lost.id)!.fields).toMatchObject({ amountPaise: 2000 });
    expect(server.rows.get(deleted.id)!.deleted).toBe(true);
    expect(store.getEntry(lost.id)!.syncState).toBe('synced');
    expect(store.getEntry(deleted.id)).toBeUndefined();
    expect(store.status().pending).toBe(0);
  });
});

describe('sync engine: resync uses the window the server states (offline-sync §7, §13)', () => {
  it('a restore that lost every entry: all of them inside the window are pushed again', async () => {
    const a = store.createEntry(spend(1000, '2026-12-02'));
    const b = store.createEntry(spend(2000, '2026-12-03'));
    await engine.sync();
    server.setWindow('2026-12-01');
    server.restore([a.id, b.id]);
    await engine.sync();
    expect(
      server
        .live()
        .map((r) => r.id)
        .sort(),
    ).toEqual([a.id, b.id].sort());
    expect(store.status().pending).toBe(0);
  });

  it('a lost entry older than every surviving one but inside the window is pushed again', async () => {
    const lost = store.createEntry(spend(1000, '2026-11-10'));
    const kept = store.createEntry(spend(2000, '2026-11-20'));
    await engine.sync();
    server.setWindow('2026-11-01');
    server.restore([lost.id]);
    await engine.sync();
    expect(
      server
        .live()
        .map((r) => r.id)
        .sort(),
    ).toEqual([kept.id, lost.id].sort());
  });

  // Lane D, via the orchestrator: occurredAt sets the streak day (offline-sync §10), so a re-push
  // after a restore keeps the time the user saved the entry, not the time of the resync.
  it('a re-pushed entry keeps the time it was first saved', async () => {
    const lost = store.createEntry(spend(1000, '2026-12-03'));
    const savedAt = store.getEntry(lost.id)!.occurredAt;
    await engine.sync();
    clock += 3 * 86_400_000;
    server.setWindow('2026-12-01');
    server.restore([lost.id]);
    await engine.sync();
    const repushed = server.pushes
      .flat()
      .filter((e) => e.entityId === lost.id)
      .at(-1)!;
    expect(Date.parse(repushed.occurredAt)).toBe(savedAt);
  });

  it('an entry dated before the window is left alone: the server may still have it', async () => {
    const old = store.createEntry(spend(1000, '2026-10-20'));
    await engine.sync();
    server.setWindow('2026-11-01');
    server.restore([old.id]);
    await engine.sync();
    expect(server.live().map((r) => r.id)).toEqual([]);
    expect(store.getEntry(old.id)!.syncState).toBe('synced');
  });
});

/** A small seeded PRNG (mulberry32), so a failing run can be replayed from its seed. */
function seeded(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(xs: T[]) => xs[Math.floor(next() * xs.length)]!,
  };
}

describe('sync engine: random edits with faults (offline-sync §16, ADR 0008)', () => {
  const FAULTS: (Override | null)[] = [
    null,
    null,
    () => 'network',
    () => 'commit-then-drop',
    () => new Response('{}', { status: 500 }),
    () => new Response('{}', { status: 413 }),
    () => new Response('{}', { status: 429, headers: { 'Retry-After': '1' } }),
  ];

  it.each(Array.from({ length: 40 }, (_, i) => i + 1))(
    'seed %i: once the faults stop, the phone and the server both hold what the user did',
    async (seed) => {
      const rng = seeded(seed);
      /** The model: what the user did, last edit wins (one writer per user, offline-sync §2). */
      const model = new Map<string, { amountPaise: number; note: string | null }>();

      for (let step = 0; step < 80; step += 1) {
        const roll = rng.next();
        const ids = [...model.keys()];
        if (roll < 0.3 || ids.length === 0) {
          const amountPaise = 100 + rng.int(100_000);
          model.set(store.createEntry(spend(amountPaise)).id, { amountPaise, note: null });
        } else if (roll < 0.5) {
          const id = rng.pick(ids);
          const patch = rng.pick([
            { amountPaise: 100 + rng.int(100_000) },
            { note: `note ${step}` },
            { note: null },
          ]);
          store.updateEntry(id, patch);
          model.set(id, { ...model.get(id)!, ...patch });
        } else if (roll < 0.6) {
          const id = rng.pick(ids);
          store.deleteEntry(id);
          model.delete(id);
        } else if (roll < 0.9) {
          const fault = rng.pick(FAULTS);
          if (fault) server.next(fault);
          const outcome = await engine.sync();
          if (outcome.state === 'waiting' && rng.next() < 0.7) clock = outcome.retryAt;
        } else {
          // Killed mid-push after the server committed; the next launch recovers.
          const hung = server.hung();
          server.next(() => 'commit-then-hang');
          await Promise.race([hung, engine.sync()]); // the sync ends early if it was backing off
          server.clearFaults();
          clock += 60_000;
          engine = newEngine();
          engine.recover();
        }
      }

      // The next launch, online, with no more faults.
      server.clearFaults();
      engine = newEngine();
      engine.recover();
      clock += BACKOFF_CAP_MS;
      let outcome = await engine.sync();
      for (let i = 0; i < 20 && outcome.state === 'waiting'; i += 1) {
        clock = outcome.retryAt;
        outcome = await engine.sync();
      }
      expect(outcome).toEqual({ state: 'done' });

      const phone = db
        .select({ id: entries.id, amountPaise: entries.amountPaise, note: entries.note })
        .from(entries)
        .where(eq(entries.deleted, false))
        .all()
        .sort((a, b) => a.id.localeCompare(b.id));
      const onServer = server
        .live()
        .map((r) => ({
          id: r.id,
          amountPaise: r.fields.amountPaise,
          note: (r.fields.note as string | null | undefined) ?? null,
        }))
        .sort((a, b) => a.id.localeCompare(b.id));
      const expected = [...model.entries()]
        .map(([id, e]) => ({ id, ...e }))
        .sort((a, b) => a.id.localeCompare(b.id));
      expect(phone).toEqual(expected);
      expect(onServer).toEqual(expected);
      expect(store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
      expect(statuses().filter((s) => s !== 'acked')).toEqual([]);
    },
  );
});
