import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { components } from '@/core/api';

/**
 * The phone's encrypted database (offline-sync.md §3): a mirror of the user's entries, the outbox
 * of changes not yet acknowledged, the sync cursor and the last server snapshots. Separate from
 * `packages/db`. Change it, then run `pnpm --filter @paisaroll/mobile db:generate`.
 */

type Schemas = components['schemas'];
export type EntryType = Schemas['EntryType'];
export type EntrySource = Schemas['EntrySource'];
export type IncomeKind = Schemas['IncomeKind'];
export type Category = NonNullable<Schemas['Entry']['category']>;
/** The `/entries` events, and goal deposits, which go to their own endpoint (conflict-log 103). */
export type SyncOp = Schemas['SyncEvent']['op'] | 'goal.deposit';

/** `pending` until the server acknowledges the latest change; `rejected` shows Fix and Delete. */
export type EntrySyncState = 'pending' | 'synced' | 'rejected';
/** `stuck`: isolated after repeated server errors (§11); later events for its entry wait. */
export type OutboxStatus = 'queued' | 'inflight' | 'acked' | 'rejected' | 'stuck';

export const entries = sqliteTable(
  'entries',
  {
    /** UUIDv7 made on the phone; server-made entries keep their server id. */
    id: text('id').primaryKey(),
    type: text('type').$type<EntryType>().notNull(),
    amountPaise: integer('amount_paise').notNull(),
    category: text('category').$type<Category>(),
    incomeKind: text('income_kind').$type<IncomeKind>(),
    note: text('note'),
    /** `YYYY-MM-DD`, an IST calendar date. */
    entryDate: text('entry_date').notNull(),
    source: text('source').$type<EntrySource>().notNull(),
    /** Device clock when the user saved it, UTC ms. */
    occurredAt: integer('occurred_at').notNull(),
    serverVersion: integer('server_version'),
    changeSeq: integer('change_seq'),
    deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
    syncState: text('sync_state').$type<EntrySyncState>().notNull(),
    rejectCode: text('reject_code'),
  },
  (t) => [index('entries_entry_date').on(t.entryDate)],
);

export const outbox = sqliteTable(
  'outbox',
  {
    /** Send order. */
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    /** UUIDv7; also the idempotency key, reused on every retry. */
    eventId: text('event_id').notNull().unique(),
    /** The entry id, the marker id for `day.no_spend`, or the goal id for `goal.deposit`. */
    entityId: text('entity_id').notNull(),
    op: text('op').$type<SyncOp>().notNull(),
    baseVersion: integer('base_version'),
    payload: text('payload', { mode: 'json' }).$type<Record<string, unknown>>(),
    occurredAt: integer('occurred_at').notNull(),
    status: text('status').$type<OutboxStatus>().notNull().default('queued'),
    /** Times sent. 0 = never sent, so it may still be compacted (§11). */
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: integer('next_attempt_at'),
    /** A code only, never data. */
    lastError: text('last_error'),
    ackedAt: integer('acked_at'),
  },
  (t) => [index('outbox_status_seq').on(t.status, t.seq), index('outbox_entity').on(t.entityId)],
);

/** One row (id 1). */
export const syncMeta = sqliteTable('sync_meta', {
  id: integer('id').primaryKey(),
  userId: text('user_id').notNull(),
  pullCursor: text('pull_cursor'),
  syncEpoch: integer('sync_epoch'),
  lastPushOkAt: integer('last_push_ok_at'),
  lastPullOkAt: integer('last_pull_ok_at'),
});

/** The last server values (streak, coins, plan, goals, …) for offline reads. */
export const snapshots = sqliteTable('snapshots', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).notNull(),
  fetchedAt: integer('fetched_at').notNull(),
});
