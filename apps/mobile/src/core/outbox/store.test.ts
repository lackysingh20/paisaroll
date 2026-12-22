import { eq } from 'drizzle-orm';
import * as SecureStore from 'expo-secure-store';
import * as ExpoSQLite from 'expo-sqlite';

import type { SqliteMock } from '../../../__mocks__/expo-sqlite';

import { DB_KEY, entries, openUserDatabase, outbox, type LocalDb } from '@/core/db';
import type { OutboxStatus } from '@/core/db/schema';

import { createOutboxStore } from './store';
import { OutboxError, type NewEntry } from './types';

// The __mocks__ stand-in, with its test helpers.
const { testing } = ExpoSQLite as unknown as SqliteMock;

const USER = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NOW = Date.parse('2026-12-05T08:14:03.120Z');

const lunch: NewEntry = {
  type: 'expense',
  amountPaise: 24000,
  category: 'eating_out',
  note: 'lunch',
  entryDate: '2026-12-05',
  source: 'text',
};

let db: LocalDb;
let close: () => void;

beforeEach(async () => {
  testing.reset();
  await SecureStore.deleteItemAsync(DB_KEY);
  ({ db, close } = await openUserDatabase(USER));
});
afterEach(() => close());

const setup = () => createOutboxStore(db, { now: () => NOW });
const events = () => db.select().from(outbox).orderBy(outbox.seq).all();

/** What a successful push does: every queued event acknowledged at version 1. */
function acknowledgeAll() {
  db.update(outbox).set({ status: 'acked', attempts: 1, ackedAt: NOW }).run();
  db.update(entries).set({ serverVersion: 1, changeSeq: 1, syncState: 'synced' }).run();
}

describe('outbox store', () => {
  it('saves the entry and its create event together, with UUIDv7 ids', () => {
    const store = setup();
    const entry = store.createEntry(lunch);
    expect(entry).toMatchObject({ ...lunch, id: expect.stringMatching(UUID_V7) });
    expect(entry.syncState).toBe('pending');
    expect(store.getEntry(entry.id)).toEqual(entry);
    const [event] = events();
    expect(event).toMatchObject({
      eventId: expect.stringMatching(UUID_V7),
      entityId: entry.id,
      op: 'entry.create',
      payload: lunch,
      occurredAt: NOW,
      status: 'queued',
      attempts: 0,
    });
    expect(event!.eventId).not.toBe(entry.id);
  });

  it('writes nothing when the event cannot be queued (one transaction)', () => {
    db.$client.execSync(
      "CREATE TRIGGER fail BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'full'); END;",
    );
    const store = setup();
    expect(() => store.createEntry(lunch)).toThrow('full');
    expect(db.select().from(entries).all()).toEqual([]);
  });

  it('folds edits into a create that was never sent; note null drops the note', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    store.updateEntry(id, { amountPaise: 25000 });
    store.updateEntry(id, { note: null });
    expect(events()).toHaveLength(1);
    expect(events()[0]!.payload).toEqual({ ...omit(lunch, 'note'), amountPaise: 25000 });
    expect(store.getEntry(id)).toMatchObject({ amountPaise: 25000, note: null });
  });

  it('queues an update against the server version once the create was sent, and merges unsent updates', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    acknowledgeAll();
    store.updateEntry(id, { amountPaise: 25000 });
    store.updateEntry(id, { category: 'food' });
    const queued = events().filter((e) => e.status === 'queued');
    expect(queued).toEqual([
      expect.objectContaining({
        op: 'entry.update',
        entityId: id,
        baseVersion: 1,
        payload: { amountPaise: 25000, category: 'food' },
      }),
    ]);
    expect(store.getEntry(id)).toMatchObject({ category: 'food', syncState: 'pending' });
  });

  it('never changes an event that was sent: a later edit gets its own event', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    db.update(outbox).set({ status: 'inflight', attempts: 1 }).run();
    store.updateEntry(id, { amountPaise: 30000 });
    expect(events().map((e) => [e.op, e.payload])).toEqual([
      ['entry.create', lunch],
      ['entry.update', { amountPaise: 30000 }],
    ]);
    // The create is in flight, so the update is made against the version it will get.
    expect(events()[1]!.baseVersion).toBe(1);
  });

  it('create, edit and delete while never sent: nothing reaches the server (scenario 3)', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    store.updateEntry(id, { amountPaise: 1000 });
    store.deleteEntry(id);
    expect(events()).toEqual([]);
    expect(store.getEntry(id)).toBeUndefined();
  });

  it('deleting a synced entry queues a delete and hides it', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    acknowledgeAll();
    store.deleteEntry(id);
    expect(events().at(-1)).toMatchObject({ op: 'entry.delete', entityId: id, baseVersion: 1 });
    expect(events().at(-1)!.payload).toBeNull();
    expect(store.getEntry(id)).toBeUndefined();
    expect(store.listEntries({ from: '2026-12-01', to: '2026-12-31' })).toEqual([]);
    expect(() => store.deleteEntry(id)).not.toThrow(); // already gone: nothing more queued
    expect(events().filter((e) => e.op === 'entry.delete')).toHaveLength(1);
  });

  it('keeps server-made entries read-only on the phone', () => {
    db.insert(entries)
      .values({
        id: '0193a8f2-0000-7000-8000-000000000001',
        type: 'salary',
        amountPaise: 5_000_000,
        entryDate: '2026-12-01',
        source: 'system',
        occurredAt: NOW,
        serverVersion: 1,
        syncState: 'synced',
      })
      .run();
    const store = setup();
    const id = '0193a8f2-0000-7000-8000-000000000001';
    expect(() => store.updateEntry(id, { amountPaise: 1 })).toThrow(new OutboxError('read_only'));
    expect(() => store.deleteEntry(id)).toThrow(new OutboxError('read_only'));
    expect(() => store.updateEntry('missing', { amountPaise: 1 })).toThrow(
      new OutboxError('not_found'),
    );
  });

  it('a "No spend today" mark\'s state: none, pending while it waits or is stuck, synced, rejected', () => {
    const store = setup();
    const day = '2026-12-05';
    const mark = (status: OutboxStatus) => db.update(outbox).set({ status }).run();
    expect(store.noSpendSyncState(day)).toBeNull();
    store.markNoSpend(day);
    expect(store.noSpendSyncState(day)).toBe('pending');
    expect(store.noSpendSyncState('2026-12-04')).toBeNull();
    mark('inflight');
    expect(store.noSpendSyncState(day)).toBe('pending');
    mark('stuck');
    expect(store.noSpendSyncState(day)).toBe('pending');
    mark('acked');
    expect(store.noSpendSyncState(day)).toBe('synced');
    // Another change waiting doesn't make the mark wait again.
    store.createEntry({ ...lunch, entryDate: '2026-12-04' });
    expect(store.noSpendSyncState(day)).toBe('synced');
  });

  it('a rejected mark says so, and marking the day again goes by the new one', () => {
    const store = setup();
    store.markNoSpend('2026-12-05');
    db.update(outbox).set({ status: 'rejected' }).run();
    expect(store.noSpendSyncState('2026-12-05')).toBe('rejected');
    store.markNoSpend('2026-12-05');
    expect(store.noSpendSyncState('2026-12-05')).toBe('pending');
  });

  it('"No spend today": queued once, only while the day has no entry', () => {
    const store = setup();
    store.markNoSpend('2026-12-05');
    expect(events()).toEqual([
      expect.objectContaining({
        op: 'day.no_spend',
        entityId: expect.stringMatching(UUID_V7),
        payload: { day: '2026-12-05' },
      }),
    ]);
    expect(store.isNoSpendMarked('2026-12-05')).toBe(true);
    expect(store.isNoSpendMarked('2026-12-04')).toBe(false);
    expect(() => store.markNoSpend('2026-12-05')).toThrow(new OutboxError('already_marked'));

    store.createEntry({ ...lunch, entryDate: '2026-12-06' });
    expect(() => store.markNoSpend('2026-12-06')).toThrow(new OutboxError('day_has_entries'));
  });

  it('a rejected marker no longer counts as marked', () => {
    const store = setup();
    store.markNoSpend('2026-12-05');
    db.update(outbox).set({ status: 'rejected', lastError: 'not_today' }).run();
    expect(store.isNoSpendMarked('2026-12-05')).toBe(false);
  });

  it('lists live entries in a date range, newest first', () => {
    const store = setup();
    const a = store.createEntry({ ...lunch, entryDate: '2026-12-03' });
    const b = store.createEntry({ ...lunch, entryDate: '2026-12-05' });
    store.createEntry({ ...lunch, entryDate: '2026-11-30' });
    expect(store.listEntries({ from: '2026-12-01', to: '2026-12-31' }).map((e) => e.id)).toEqual([
      b.id,
      a.id,
    ]);
  });

  it('a rejected create is fixed by editing it: a fresh create is queued', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    db.update(outbox).set({ status: 'rejected', attempts: 1, lastError: 'cycle_closed' }).run();
    db.update(entries)
      .set({ syncState: 'rejected', rejectCode: 'cycle_closed' })
      .where(eq(entries.id, id))
      .run();
    store.updateEntry(id, { entryDate: '2026-12-04' });
    const fresh = events().filter((e) => e.status === 'queued');
    expect(fresh).toEqual([
      expect.objectContaining({
        op: 'entry.create',
        entityId: id,
        payload: { ...lunch, entryDate: '2026-12-04' },
      }),
    ]);
    expect(store.getEntry(id)).toMatchObject({ syncState: 'pending', rejectCode: null });
  });

  it('deleting a rejected create removes it from the phone, sending nothing', () => {
    const store = setup();
    const { id } = store.createEntry(lunch);
    db.update(outbox).set({ status: 'rejected', attempts: 1, lastError: 'cycle_closed' }).run();
    store.deleteEntry(id);
    expect(store.getEntry(id)).toBeUndefined();
    expect(events().filter((e) => e.status === 'queued')).toEqual([]);
  });

  it('counts what is waiting, and tells listeners after every write', () => {
    const store = setup();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);
    const { id } = store.createEntry(lunch);
    store.markNoSpend('2026-12-04');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.status()).toEqual({
      pending: 2,
      rejected: 0,
      stuck: 0,
      oldestPendingAt: NOW,
      lastSyncedAt: null,
    });
    unsubscribe();
    store.deleteEntry(id);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps server snapshots for offline reads', () => {
    const store = setup();
    expect(store.snapshot('streak')).toBeUndefined();
    store.saveSnapshot('streak', { current: 4 });
    expect(store.snapshot('streak')).toEqual({ value: { current: 4 }, fetchedAt: NOW });
  });
});

function omit<T extends object, K extends keyof T>(value: T, key: K): Omit<T, K> {
  const { [key]: _drop, ...rest } = value;
  return rest;
}

describe('pendingSpendIds (I10)', () => {
  it('lists spends waiting to sync: not income, not deleted ones', () => {
    const store = setup();
    const a = store.createEntry(lunch);
    store.createEntry({ ...lunch, type: 'income', category: undefined, incomeKind: 'bonus' });
    const c = store.createEntry({ ...lunch, note: 'tea' });
    store.deleteEntry(c.id);
    expect(store.pendingSpendIds()).toEqual([a.id]);
  });
});
