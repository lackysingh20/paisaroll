/**
 * For tests only: an in-memory outbox behind WS3's `Outbox` interface, which screen tests may pass
 * instead of the encrypted one (`src/core/outbox/types.ts`). It keeps everything in memory and never
 * syncs, so entries stay "Waiting to sync".
 *
 * A screen test mounts the whole app, whose root layout holds the real `OutboxProvider`. Replace it
 * with one serving this fake by adding, at the top of the test file:
 *
 *   jest.mock('@/core/outbox/OutboxProvider', () =>
 *     jest.requireActual('@/features/spends/testing/memory-outbox').mockOutboxProvider(),
 *   );
 */
import type { ReactNode } from 'react';

import type { EntryType } from '@/core/db/schema';
import type { LocalEntry, Outbox, QueuedDeposit } from '@/core/outbox';
// From the types file: the provider module is the one being replaced.
import { OutboxError, type SnapshotKey } from '@/core/outbox/types';

export type { LocalEntry, Outbox };

const PHONE_TYPES: readonly EntryType[] = ['expense', 'income', 'investment'];

/** The in-memory fake. `now` and `newId` are injectable for tests. */
export function createMemoryOutbox(
  deps: { now?: () => number; newId?: () => string } = {},
): Outbox {
  const now = deps.now ?? Date.now;
  const newId = deps.newId ?? (() => globalThis.crypto.randomUUID());
  const rows = new Map<string, LocalEntry>();
  const noSpendDays = new Set<string>();
  const deposits = new Map<string, QueuedDeposit>();
  const snapshots = new Map<SnapshotKey, { value: unknown; fetchedAt: number }>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const live = (id: string) => {
    const row = rows.get(id);
    if (!row) throw new OutboxError('not_found');
    if (!PHONE_TYPES.includes(row.type)) throw new OutboxError('read_only');
    return row;
  };

  const createEntry: Outbox['createEntry'] = (input) => {
    const row: LocalEntry = {
      id: newId(),
      type: input.type,
      amountPaise: input.amountPaise,
      category: 'category' in input ? (input.category ?? null) : null,
      incomeKind: input.type === 'income' ? input.incomeKind : null,
      note: input.note ?? null,
      entryDate: input.entryDate,
      source: input.source,
      occurredAt: now(),
      syncState: 'pending',
      rejectCode: null,
    };
    rows.set(row.id, row);
    notify();
    return row;
  };

  return {
    wasReset: false,
    createEntry,
    createEntries: (inputs) => inputs.map(createEntry),
    updateEntry(id, patch) {
      const defined = Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ) as Partial<LocalEntry>;
      const next: LocalEntry = { ...live(id), ...defined, syncState: 'pending', rejectCode: null };
      rows.set(id, next);
      notify();
      return next;
    },
    deleteEntry(id) {
      if (!rows.has(id)) return;
      live(id);
      rows.delete(id);
      notify();
    },
    markNoSpend(day) {
      if ([...rows.values()].some((r) => r.entryDate === day))
        throw new OutboxError('day_has_entries');
      if (noSpendDays.has(day)) throw new OutboxError('already_marked');
      noSpendDays.add(day);
      notify();
    },
    isNoSpendMarked: (day) => noSpendDays.has(day),
    /** The fake keeps no per-event state: a mark has synced once nothing waits (tests override `status`). */
    noSpendSyncState(day) {
      if (!noSpendDays.has(day)) return null;
      const { pending, stuck } = this.status();
      return pending + stuck > 0 ? 'pending' : 'synced';
    },
    getEntry: (id) => rows.get(id),
    listEntries: ({ from, to }) =>
      [...rows.values()]
        .filter((r) => r.entryDate >= from && r.entryDate <= to)
        .sort((a, b) =>
          a.entryDate === b.entryDate
            ? b.occurredAt - a.occurredAt
            : a.entryDate < b.entryDate
              ? 1
              : -1,
        ),
    queueDeposit(deposit) {
      if (!deposits.has(deposit.id))
        deposits.set(deposit.id, { ...deposit, syncState: 'pending', rejectCode: null });
      notify();
    },
    queuedDeposits: () => [...deposits.values()],
    removeDeposit(id) {
      if (deposits.get(id)?.syncState === 'rejected') deposits.delete(id);
      notify();
    },
    status() {
      const all = [...rows.values()];
      const pending = all.filter((r) => r.syncState === 'pending');
      return {
        pending: pending.length + noSpendDays.size + deposits.size,
        rejected: all.filter((r) => r.syncState === 'rejected').length,
        stuck: 0,
        oldestPendingAt: pending.length ? Math.min(...pending.map((r) => r.occurredAt)) : null,
        lastSyncedAt: null,
      };
    },
    snapshot<T>(key: SnapshotKey) {
      return snapshots.get(key) as { value: T; fetchedAt: number } | undefined;
    },
    saveSnapshot(key, value) {
      snapshots.set(key, { value, fetchedAt: now() });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    syncNow: () => undefined,
    prepareSignOut: async () => [...rows.values()].filter((r) => r.syncState !== 'synced').length,
  };
}

let current: Outbox | null = null;

/** Serve this outbox to the app (a new empty fake when none is given; null: still opening). */
export function resetEntriesOutboxForTests(outbox: Outbox | null = createMemoryOutbox()): void {
  current = outbox;
}

/** The `OutboxProvider` module with its provider swapped for one that serves the fake above. */
export function mockOutboxProvider() {
  const actual = jest.requireActual<typeof import('@/core/outbox/OutboxProvider')>(
    '@/core/outbox/OutboxProvider',
  );
  function MemoryOutboxProvider({ children }: { children: ReactNode }) {
    return <actual.OutboxContext value={current}>{children}</actual.OutboxContext>;
  }
  return { ...actual, OutboxProvider: MemoryOutboxProvider };
}
