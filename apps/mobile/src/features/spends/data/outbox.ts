/**
 * TEMPORARY (until WS3's encrypted outbox, M2 step 13, reaches `main`): a copy of WS3's `Outbox`
 * interface from `src/core/outbox/types.ts` on `ws3/mobile-m2`, and an in-memory fake behind it, as
 * the WS8 brief and STATUS.md allow. When WS3 merges, delete this file's types and fake, and make
 * `useEntriesOutbox` return `useOutbox()` from `@/core/outbox`. Screens only use this hook.
 *
 * The fake keeps everything in memory and never syncs: entries stay "Waiting to sync".
 */
import { createContext, useContext } from 'react';

import type { components } from '@/core/api';

type Schemas = components['schemas'];
export type EntryType = Schemas['EntryType'];
export type EntrySource = Schemas['EntrySource'];
export type IncomeKind = Schemas['IncomeKind'];
export type Category = NonNullable<Schemas['Entry']['category']>;
export type EntrySyncState = 'pending' | 'synced' | 'rejected';

/** What the phone can create: expense, income or investment (contract `NewEntry`). */
export type NewEntry = Schemas['NewEntry'];
/** Only the fields that changed; `note: null` clears the note (contract `EntryPatch`). */
export type EntryPatch = Schemas['EntryPatch'];

export interface LocalEntry {
  id: string;
  type: EntryType;
  amountPaise: number;
  category: Category | null;
  incomeKind: IncomeKind | null;
  note: string | null;
  /** `YYYY-MM-DD`, IST. */
  entryDate: string;
  source: EntrySource;
  occurredAt: number;
  /** `pending`: saved on this phone, syncing. `rejected`: show it with Fix and Delete. */
  syncState: EntrySyncState;
  /** The server's reason when rejected (`SyncRejectCode`), else null. */
  rejectCode: string | null;
}

export interface SyncStatus {
  pending: number;
  rejected: number;
  stuck: number;
  oldestPendingAt: number | null;
  lastSyncedAt: number | null;
}

export type SnapshotKey = 'streak' | 'coins' | 'referrals' | 'tracker' | 'plan' | 'goals';

export type OutboxErrorCode = 'not_found' | 'read_only' | 'day_has_entries' | 'already_marked';

export class OutboxError extends Error {
  constructor(readonly code: OutboxErrorCode) {
    super(code);
    this.name = 'OutboxError';
  }
}

export interface Outbox {
  readonly wasReset: boolean;
  createEntry(entry: NewEntry): LocalEntry;
  updateEntry(id: string, patch: EntryPatch): LocalEntry;
  deleteEntry(id: string): void;
  markNoSpend(day: string): void;
  isNoSpendMarked(day: string): boolean;
  getEntry(id: string): LocalEntry | undefined;
  listEntries(range: { from: string; to: string }): LocalEntry[];
  status(): SyncStatus;
  snapshot<T>(key: SnapshotKey): { value: T; fetchedAt: number } | undefined;
  saveSnapshot(key: SnapshotKey, value: unknown): void;
  subscribe(listener: () => void): () => void;
  syncNow(): void;
  prepareSignOut(): Promise<number>;
}

const PHONE_TYPES: readonly EntryType[] = ['expense', 'income', 'investment'];

/** The in-memory fake. `now` and `newId` are injectable for tests. */
export function createMemoryOutbox(
  deps: { now?: () => number; newId?: () => string } = {},
): Outbox {
  const now = deps.now ?? Date.now;
  const newId = deps.newId ?? (() => globalThis.crypto.randomUUID());
  const rows = new Map<string, LocalEntry>();
  const noSpendDays = new Set<string>();
  const snapshots = new Map<SnapshotKey, { value: unknown; fetchedAt: number }>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const live = (id: string) => {
    const row = rows.get(id);
    if (!row) throw new OutboxError('not_found');
    if (!PHONE_TYPES.includes(row.type)) throw new OutboxError('read_only');
    return row;
  };

  return {
    wasReset: false,
    createEntry(input) {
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
    },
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
    status() {
      const all = [...rows.values()];
      const pending = all.filter((r) => r.syncState === 'pending');
      return {
        pending: pending.length + noSpendDays.size,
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

/** Tests pass their own outbox; the app shares one fake until WS3's provider is mounted. */
export const EntriesOutboxContext = createContext<Outbox | null>(null);

let shared: Outbox | undefined;

/** The signed-in user's entries. With WS3's outbox this is null while signed out. */
export function useEntriesOutbox(): Outbox | null {
  const provided = useContext(EntriesOutboxContext);
  return provided ?? (shared ??= createMemoryOutbox());
}

/** For tests: start the shared fake again, or use the one given. */
export function resetEntriesOutboxForTests(outbox?: Outbox): void {
  shared = outbox;
}
