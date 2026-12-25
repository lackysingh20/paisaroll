import { and, count, desc, eq, gte, inArray, lte, min, ne, sql } from 'drizzle-orm';

import {
  entries,
  outbox,
  snapshots,
  syncMeta,
  type EntryType,
  type LocalDb,
  type SyncOp,
} from '@/core/db';
import { uuidv7 } from '@/core/ids';
import { logWarning } from '@/core/log';

import {
  OutboxError,
  type EntryPatch,
  type LocalEntry,
  type NewEntry,
  type Outbox,
  type SnapshotKey,
  type SyncStatus,
} from './types';

/** The types the phone creates; the rest (salary, goal deposits, bills) are server-made. */
const PHONE_TYPES: readonly EntryType[] = ['expense', 'income', 'investment'];

type Tx = Parameters<Parameters<LocalDb['transaction']>[0]>[0];
type EntryRow = typeof entries.$inferSelect;
type Payload = Record<string, unknown>;

/** The local half of the outbox; `startOutbox` adds `wasReset`, `syncNow` and `prepareSignOut`. */
export type OutboxStore = Omit<Outbox, 'syncNow' | 'prepareSignOut' | 'wasReset'> & {
  /** Tells subscribers that something changed (the sync engine calls it after applying). */
  notify: () => void;
  /** Spends waiting to sync, for the I10 "All caught up" toast (`caught-up.ts`). */
  pendingSpendIds: () => string[];
};

export interface OutboxStoreDeps {
  now: () => number;
}

function toLocal({
  serverVersion: _v,
  changeSeq: _c,
  deleted: _d,
  ...entry
}: EntryRow): LocalEntry {
  return entry;
}

/** The patch without its absent fields. */
function defined(patch: EntryPatch): Payload {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
}

/** A create payload with the edits folded in; `note: null` removes the note. */
function mergeIntoCreate(payload: Payload, patch: EntryPatch): Payload {
  const merged = { ...payload };
  for (const [key, value] of Object.entries(defined(patch))) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

/** The contract `NewEntry` for a row, to queue it again after the server rejected its create. */
export function newEntryFrom(row: EntryRow): NewEntry {
  const entry: Payload = {
    type: row.type,
    amountPaise: row.amountPaise,
    entryDate: row.entryDate,
    source: row.source,
  };
  if (row.category) entry.category = row.category;
  if (row.type === 'income') entry.incomeKind = row.incomeKind;
  if (row.note) entry.note = row.note;
  return entry as NewEntry;
}

/**
 * Entries on this phone and their queued changes (offline-sync.md §3–§5, §11). Each write saves
 * the row and its outbox event in one SQLite transaction. Events never sent are compacted; an event
 * that was sent is never changed, because the server may already have applied it.
 */
export function createOutboxStore(db: LocalDb, deps: OutboxStoreDeps): OutboxStore {
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  const findLive = (tx: Tx | LocalDb, id: string) =>
    tx
      .select()
      .from(entries)
      .where(and(eq(entries.id, id), eq(entries.deleted, false)))
      .get();

  /** Events for the entry that were never sent (attempts 0), oldest first. */
  const unsentFor = (tx: Tx, id: string) =>
    tx
      .select()
      .from(outbox)
      .where(and(eq(outbox.entityId, id), eq(outbox.status, 'queued'), eq(outbox.attempts, 0)))
      .orderBy(outbox.seq)
      .all();

  /** False when the server never got this entry: no create, or its create was rejected. */
  const serverMayHave = (tx: Tx, row: EntryRow) =>
    row.serverVersion !== null ||
    tx
      .select({ seq: outbox.seq })
      .from(outbox)
      .where(
        and(
          eq(outbox.entityId, row.id),
          eq(outbox.op, 'entry.create'),
          ne(outbox.status, 'rejected'),
        ),
      )
      .get() !== undefined;

  const queue = (
    tx: Tx,
    event: { entityId: string; op: SyncOp; baseVersion?: number; payload?: Payload },
  ) => {
    const now = deps.now();
    tx.insert(outbox)
      .values({ eventId: uuidv7(now), occurredAt: now, ...event })
      .run();
  };

  const isMarked = (tx: Tx | LocalDb, day: string) =>
    tx
      .select({ seq: outbox.seq })
      .from(outbox)
      .where(
        and(
          eq(outbox.op, 'day.no_spend'),
          ne(outbox.status, 'rejected'),
          sql`json_extract(${outbox.payload}, '$.day') = ${day}`,
        ),
      )
      .get() !== undefined;

  function createEntries(inputs: NewEntry[]): LocalEntry[] {
    const rows = inputs.map((input): EntryRow => {
      const now = deps.now();
      return {
        id: uuidv7(now),
        type: input.type,
        amountPaise: input.amountPaise,
        category: 'category' in input ? (input.category ?? null) : null,
        incomeKind: input.type === 'income' ? input.incomeKind : null,
        note: input.note ?? null,
        entryDate: input.entryDate,
        source: input.source,
        occurredAt: now,
        serverVersion: null,
        changeSeq: null,
        deleted: false,
        syncState: 'pending',
        rejectCode: null,
      };
    });
    db.transaction((tx) => {
      rows.forEach((row, i) => {
        tx.insert(entries).values(row).run();
        queue(tx, { entityId: row.id, op: 'entry.create', payload: { ...inputs[i]! } });
      });
    });
    notify();
    return rows.map(toLocal);
  }

  return {
    notify,

    createEntry: (input) => createEntries([input])[0]!,

    createEntries,

    updateEntry(id, patch) {
      const updated = db.transaction((tx) => {
        const row = findLive(tx, id);
        if (!row) throw new OutboxError('not_found');
        if (!PHONE_TYPES.includes(row.type)) throw new OutboxError('read_only');
        const next: EntryRow = {
          ...row,
          ...defined(patch),
          syncState: 'pending',
          rejectCode: null,
        };
        tx.update(entries).set(next).where(eq(entries.id, id)).run();

        const unsent = unsentFor(tx, id);
        const create = unsent.find((e) => e.op === 'entry.create');
        const update = unsent.findLast((e) => e.op === 'entry.update');
        if (create) {
          const payload = mergeIntoCreate(create.payload ?? {}, patch);
          tx.update(outbox).set({ payload }).where(eq(outbox.seq, create.seq)).run();
        } else if (!serverMayHave(tx, row)) {
          queue(tx, { entityId: id, op: 'entry.create', payload: { ...newEntryFrom(next) } });
        } else if (update) {
          const payload = { ...update.payload, ...defined(patch) };
          tx.update(outbox).set({ payload }).where(eq(outbox.seq, update.seq)).run();
        } else {
          // A create always lands as version 1, so an unacknowledged one is edited against 1.
          const baseVersion = row.serverVersion ?? 1;
          queue(tx, { entityId: id, op: 'entry.update', baseVersion, payload: defined(patch) });
        }
        return next;
      });
      notify();
      return toLocal(updated);
    },

    deleteEntry(id) {
      const changed = db.transaction((tx) => {
        const row = findLive(tx, id);
        if (!row) return false;
        if (!PHONE_TYPES.includes(row.type)) throw new OutboxError('read_only');
        const neverSent = unsentFor(tx, id).some((e) => e.op === 'entry.create');
        if (neverSent || !serverMayHave(tx, row)) {
          // The server never had it: drop the entry and its events.
          tx.delete(outbox).where(eq(outbox.entityId, id)).run();
          tx.delete(entries).where(eq(entries.id, id)).run();
        } else {
          tx.update(entries)
            .set({ deleted: true, syncState: 'pending', rejectCode: null })
            .where(eq(entries.id, id))
            .run();
          queue(tx, { entityId: id, op: 'entry.delete', baseVersion: row.serverVersion ?? 1 });
        }
        return true;
      });
      if (changed) notify();
    },

    markNoSpend(day) {
      db.transaction((tx) => {
        const entry = tx
          .select({ id: entries.id })
          .from(entries)
          .where(and(eq(entries.entryDate, day), eq(entries.deleted, false)))
          .get();
        if (entry) throw new OutboxError('day_has_entries');
        if (isMarked(tx, day)) throw new OutboxError('already_marked');
        queue(tx, { entityId: uuidv7(deps.now()), op: 'day.no_spend', payload: { day } });
      });
      notify();
    },

    isNoSpendMarked: (day) => isMarked(db, day),

    noSpendSyncState(day) {
      const mark = db
        .select({ status: outbox.status })
        .from(outbox)
        .where(
          and(
            eq(outbox.op, 'day.no_spend'),
            sql`json_extract(${outbox.payload}, '$.day') = ${day}`,
          ),
        )
        .orderBy(desc(outbox.seq))
        .get();
      if (!mark) return null;
      if (mark.status === 'acked') return 'synced';
      return mark.status === 'rejected' ? 'rejected' : 'pending';
    },

    getEntry(id) {
      const row = findLive(db, id);
      return row ? toLocal(row) : undefined;
    },

    pendingSpendIds() {
      return db
        .select({ id: entries.id })
        .from(entries)
        .where(
          and(
            eq(entries.syncState, 'pending'),
            eq(entries.type, 'expense'),
            eq(entries.deleted, false),
          ),
        )
        .all()
        .map((r) => r.id);
    },

    listEntries({ from, to }) {
      return db
        .select()
        .from(entries)
        .where(
          and(eq(entries.deleted, false), gte(entries.entryDate, from), lte(entries.entryDate, to)),
        )
        .orderBy(desc(entries.entryDate), desc(entries.occurredAt))
        .all()
        .map(toLocal);
    },

    queueDeposit({ id, goalId, amountPaise, depositDate, recordedAt }) {
      db.insert(outbox)
        .values({
          eventId: id,
          entityId: goalId,
          op: 'goal.deposit',
          payload: { amountPaise, depositDate },
          occurredAt: recordedAt,
        })
        .onConflictDoNothing()
        .run();
      notify();
    },

    queuedDeposits() {
      return db
        .select()
        .from(outbox)
        .where(and(eq(outbox.op, 'goal.deposit'), ne(outbox.status, 'acked')))
        .orderBy(outbox.seq)
        .all()
        .map((row) => ({
          id: row.eventId,
          goalId: row.entityId,
          ...(row.payload as { amountPaise: number; depositDate: string }),
          recordedAt: row.occurredAt,
          syncState: row.status === 'rejected' ? 'rejected' : 'pending',
          rejectCode: row.status === 'rejected' ? row.lastError : null,
        }));
    },

    removeDeposit(id) {
      db.delete(outbox)
        .where(
          and(eq(outbox.eventId, id), eq(outbox.op, 'goal.deposit'), eq(outbox.status, 'rejected')),
        )
        .run();
      notify();
    },

    status(): SyncStatus {
      const waiting = db
        .select({ pending: count(), oldest: min(outbox.occurredAt) })
        .from(outbox)
        .where(inArray(outbox.status, ['queued', 'inflight']))
        .get();
      const stuck = db.select({ n: count() }).from(outbox).where(eq(outbox.status, 'stuck')).get();
      const rejected = db
        .select({ n: count() })
        .from(entries)
        .where(and(eq(entries.syncState, 'rejected'), eq(entries.deleted, false)))
        .get();
      const meta = db.select().from(syncMeta).get();
      const synced = [meta?.lastPushOkAt, meta?.lastPullOkAt].filter((t): t is number => !!t);
      return {
        pending: waiting?.pending ?? 0,
        rejected: rejected?.n ?? 0,
        stuck: stuck?.n ?? 0,
        oldestPendingAt: waiting?.oldest ?? null,
        lastSyncedAt: synced.length ? Math.max(...synced) : null,
      };
    },

    snapshot<T>(key: SnapshotKey) {
      const row = db.select().from(snapshots).where(eq(snapshots.key, key)).get();
      return row ? { value: row.value as T, fetchedAt: row.fetchedAt } : undefined;
    },

    saveSnapshot(key, value) {
      const fetchedAt = deps.now();
      try {
        db.insert(snapshots)
          .values({ key, value, fetchedAt })
          .onConflictDoUpdate({ target: snapshots.key, set: { value, fetchedAt } })
          .run();
      } catch (e) {
        // Storage full, or signed out while the answer was on its way. The name only: no data.
        logWarning('snapshot_not_saved', e instanceof Error ? e.name : typeof e);
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
