import type { components } from '@/core/api';
import type {
  Category,
  EntrySource,
  EntrySyncState,
  EntryType,
  IncomeKind,
} from '@/core/db/schema';

/** What the phone can create: expense, income or investment (contract `NewEntry`). */
export type NewEntry = components['schemas']['NewEntry'];
/** Only the fields that changed; `note: null` clears the note (contract `EntryPatch`). */
export type EntryPatch = components['schemas']['EntryPatch'];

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

/** Money added to a goal that the server doesn't have yet (conflict-log 103). */
export interface QueuedDeposit {
  /** The idempotency key: the same on every try, so the money is added once. */
  id: string;
  goalId: string;
  amountPaise: number;
  /** `YYYY-MM-DD`, IST. */
  depositDate: string;
  /** Device clock when the user saved it, UTC ms. */
  recordedAt: number;
  /** `rejected`: the server refused it; show the reason with Remove. */
  syncState: 'pending' | 'rejected';
  rejectCode: string | null;
}

export interface SyncStatus {
  /** Changes saved on this phone that the server hasn't acknowledged. */
  pending: number;
  rejected: number;
  /** Isolated after repeated server errors; they wait for a fix (offline-sync §11). */
  stuck: number;
  oldestPendingAt: number | null;
  lastSyncedAt: number | null;
}

/** Server values kept for offline reads (offline-sync §3 `snapshots`). */
export type SnapshotKey =
  | 'streak'
  | 'coins'
  | 'referrals'
  | 'tracker'
  | 'plan'
  | 'goals'
  /** The last `GET /bills` list, for P-Bills and the Spends bills block offline. */
  | 'bills'
  /** The coin history as last read, for P-CoinHistory offline. */
  | 'coinHistory'
  /** One goal's money in and out, for P-GoalDetail offline. */
  | `deposits:${string}`;

export type OutboxErrorCode = 'not_found' | 'read_only' | 'day_has_entries' | 'already_marked';

export class OutboxError extends Error {
  constructor(readonly code: OutboxErrorCode) {
    super(code);
    this.name = 'OutboxError';
  }
}

/**
 * Entries on this phone and their sync (offline-sync.md). Every write is saved locally at once and
 * queued for the server; reads never wait for the network. Screens get it from `useOutbox()`; screen
 * tests can pass an in-memory fake of this interface to `<OutboxContext value={fake}>`.
 */
export interface Outbox {
  /**
   * True when this phone's database had to start again empty because its key was lost (for
   * example the Keychain didn't come back): changes not yet synced are gone, so tell the user
   * (offline-sync §12). Everything synced comes back from the server.
   */
  readonly wasReset: boolean;
  createEntry(entry: NewEntry): LocalEntry;
  /** All of them or, when the phone can't save (its storage is full), none: this throws. */
  createEntries(entries: NewEntry[]): LocalEntry[];
  /** Throws `OutboxError('read_only')` for entries the server made (salary, goal deposits, bills). */
  updateEntry(id: string, patch: EntryPatch): LocalEntry;
  deleteEntry(id: string): void;
  /** "No spend today" (conflict-log 33): only while `day` has no entry, once a day. */
  markNoSpend(day: string): void;
  isNoSpendMarked(day: string): boolean;
  /**
   * Where `day`'s "No spend today" mark stands, as an entry's `syncState`: `pending` until the server
   * has it. Null when the day was never marked on this phone.
   */
  noSpendSyncState(day: string): EntrySyncState | null;
  getEntry(id: string): LocalEntry | undefined;
  /** Live entries with `from <= entryDate <= to`, newest first. */
  listEntries(range: { from: string; to: string }): LocalEntry[];
  /** A goal deposit that couldn't reach the server. Queueing the same id again changes nothing. */
  queueDeposit(deposit: Omit<QueuedDeposit, 'syncState' | 'rejectCode'>): void;
  /** Deposits still waiting or refused, oldest first; a synced one is gone from here. */
  queuedDeposits(): QueuedDeposit[];
  /** Clears a refused deposit. A waiting one stays: the server may already have it. */
  removeDeposit(id: string): void;
  status(): SyncStatus;
  snapshot<T>(key: SnapshotKey): { value: T; fetchedAt: number } | undefined;
  /** Best effort: a copy that can't be saved (storage full) is skipped, and the last one stays. */
  saveSnapshot(key: SnapshotKey, value: unknown): void;
  /** Called after every local write and every sync that changed something. */
  subscribe(listener: () => void): () => void;
  /** Sync soon (debounced); for pull-to-refresh. */
  syncNow(): void;
  /** Before a voluntary sign-out: a last sync, then how many changes would be lost (§12). */
  prepareSignOut(): Promise<number>;
}
