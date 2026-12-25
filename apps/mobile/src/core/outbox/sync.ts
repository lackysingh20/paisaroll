import { and, eq, gt, inArray, ne, notInArray, sql } from 'drizzle-orm';

import type { ApiClient, components } from '@/core/api';
import { entries, outbox, syncMeta, type EntrySource, type LocalDb } from '@/core/db';
import { uuidv7 } from '@/core/ids';

import { newEntryFrom, type OutboxStore } from './store';
import type { NewEntry } from './types';

type Schemas = components['schemas'];
type SyncEvent = Schemas['SyncEvent'];
type PushResponse = Schemas['PushEntriesResponse'];
type Change = Schemas['Entry'] | Schemas['EntryTombstone'];
type OutboxRow = typeof outbox.$inferSelect;
type Tx = Parameters<Parameters<LocalDb['transaction']>[0]>[0];

/** A full pull (§13): what the server sent so far, kept in memory until it can be reconciled. */
interface Resync {
  seen: Map<string, Change>;
  cursor?: string;
  epoch?: number;
  /** The first-sync window the first page states (§7); null: no window. */
  windowStart?: string | null;
}

/** Offline-sync §6, §7, §11 (values marked Proposed there). */
export const MAX_BATCH = 100;
export const PAGE_SIZE = 500;
export const BACKOFF_BASE_MS = 2_000;
export const BACKOFF_CAP_MS = 5 * 60_000;
/** The longest wait a server can ask for: a mistaken Retry-After must not switch sync off. */
export const RETRY_AFTER_CAP_MS = 24 * 60 * 60_000;
/** Consecutive 5xx answers to one batch before it is split to find a poison event. */
export const POISON_AFTER = 5;
/** CL 95: a deposit reaching the server later than this after it was saved is a background one. */
export const BACKGROUND_AFTER_MS = 5 * 60_000;

const DEVICE_SOURCES: readonly EntrySource[] = ['manual', 'voice', 'text'];

export type SyncOutcome =
  | { state: 'done' }
  /** Back off: network error, timeout, 5xx, 429 or 503. Try again at `retryAt` or on reconnect. */
  | { state: 'waiting'; retryAt: number }
  /** The session can't sync (401 after a refresh, 403 another device): sign in again. */
  | { state: 'stopped'; reason: 'unauthorized' | 'device_mismatch' };

export interface SyncEngineDeps {
  db: LocalDb;
  api: ApiClient;
  store: OutboxStore;
  deviceId: () => string;
  now?: () => number;
  /** In [0, 1), for full-jitter backoff. */
  random?: () => number;
  /** An event was isolated as poison; report the code only, never data (§11). */
  onStuck?: (code: string) => void;
  /**
   * A queued deposit crossed a goal milestone (owner, 2026-12-23): the app shows its celebration.
   * Only when it synced within 5 minutes of being saved; later, it is a background deposit and the
   * server sends N15 instead (CL 95). PROPOSED: the phone's clock decides the 5 minutes.
   */
  onMilestone?: (milestone: { milestone: number; coins: number; name: string }) => void;
}

export interface SyncEngine {
  /**
   * Push, then pull until done. One loop at a time: a call during a run queues one more run.
   * `retryNow` ends a back-off that followed no answer (the phone may be back online), never one
   * the server caused.
   */
  sync(options?: { retryNow: boolean }): Promise<SyncOutcome>;
  /**
   * At launch: events left in flight by a killed app go back to the queue (they are resent and
   * answered `duplicate` if the server had them), and stuck events get one more chance.
   */
  recover(): void;
}

/** Seconds, or an HTTP date. */
function retryAfterMs(response: Response, now: number): number | null {
  const value = response.headers.get('Retry-After');
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

type EntryEventRow = OutboxRow & { op: SyncEvent['op'] };

function toEvent(row: EntryEventRow): SyncEvent {
  const base = {
    eventId: row.eventId,
    entityId: row.entityId,
    occurredAt: new Date(row.occurredAt).toISOString(),
  };
  switch (row.op) {
    case 'entry.create':
      return { ...base, op: row.op, payload: row.payload as NewEntry };
    case 'entry.update':
      return {
        ...base,
        op: row.op,
        baseVersion: row.baseVersion ?? 1,
        payload: row.payload as Schemas['EntryPatch'],
      };
    case 'entry.delete':
      return { ...base, op: row.op, baseVersion: row.baseVersion ?? 1 };
    case 'day.no_spend':
      return { ...base, op: row.op, payload: row.payload as { day: string } };
  }
}

/** Events still to be acknowledged for an entry. */
function hasOpenEvents(tx: Tx, entityId: string): boolean {
  return (
    tx
      .select({ seq: outbox.seq })
      .from(outbox)
      .where(
        and(eq(outbox.entityId, entityId), inArray(outbox.status, ['queued', 'inflight', 'stuck'])),
      )
      .get() !== undefined
  );
}

/**
 * The sync loop (offline-sync.md §6–§7, §11, §13): pushes queued events oldest first in batches,
 * then goal deposits one by one, then pulls changes after the saved cursor. Every event is
 * idempotent, so any unknown outcome is retried with the same event id.
 */
export function createSyncEngine(deps: SyncEngineDeps): SyncEngine {
  const { db, api, store } = deps;
  const now = deps.now ?? Date.now;
  const random = deps.random ?? Math.random;

  let batchSize = MAX_BATCH;
  /** Consecutive failed requests, for backoff. */
  let failures = 0;
  /** Consecutive 5xx answers to the current batch. */
  let serverErrors = 0;
  /** Consecutive 5xx answers to the current goal deposit. */
  let depositErrors = 0;
  let retryAt = 0;
  /** When the wait began: a clock before it was put back, so `retryAt` no longer means anything. */
  let waitFrom = 0;
  /** The current back-off followed a request that got no answer. */
  let noAnswer = false;
  let running: Promise<SyncOutcome> | null = null;
  let again = false;
  let retrySoon = false;

  function backoff(after?: number | null): SyncOutcome {
    failures += 1;
    noAnswer = false;
    const own = Math.floor(random() * Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** failures));
    // Never sooner than the server asked, nor than the back-off: `Retry-After: 0` would be a loop.
    const delay = Math.max(own, Math.min(after ?? 0, RETRY_AFTER_CAP_MS));
    waitFrom = now();
    retryAt = waitFrom + delay;
    return { state: 'waiting', retryAt };
  }

  /** Network error or timeout. */
  function unreachable(): SyncOutcome {
    const waiting = backoff();
    noAnswer = true;
    return waiting;
  }

  function succeeded() {
    failures = 0;
    retryAt = 0;
  }

  const meta = () => db.select().from(syncMeta).get()!;

  /** Queued, and not waiting behind a stuck event of the same entry or goal. */
  function sendable() {
    const stuck = db
      .select({ entityId: outbox.entityId })
      .from(outbox)
      .where(eq(outbox.status, 'stuck'));
    return and(eq(outbox.status, 'queued'), notInArray(outbox.entityId, stuck));
  }

  function nextBatch(): EntryEventRow[] {
    return db
      .select()
      .from(outbox)
      .where(and(sendable(), ne(outbox.op, 'goal.deposit')))
      .orderBy(outbox.seq)
      .limit(batchSize)
      .all() as EntryEventRow[];
  }

  function setStatus(batch: OutboxRow[], status: 'queued' | 'inflight') {
    const seqs = batch.map((e) => e.seq);
    db.update(outbox)
      .set(
        status === 'inflight'
          ? { status, attempts: sql`${outbox.attempts} + 1` }
          : { status: 'queued' },
      )
      .where(inArray(outbox.seq, seqs))
      .run();
  }

  /** Splits the batch; a single event that still fails is set aside as stuck (§11). */
  function isolate(batch: OutboxRow[], code: string) {
    serverErrors = 0;
    if (batch.length > 1) {
      batchSize = Math.ceil(batch.length / 2);
      return;
    }
    const [event] = batch;
    db.update(outbox)
      .set({ status: 'stuck', lastError: code })
      .where(eq(outbox.seq, event!.seq))
      .run();
    batchSize = MAX_BATCH;
    deps.onStuck?.(code);
    store.notify();
  }

  /**
   * A refused create with later changes behind it: the server has no entry for them to change, so
   * what the user left is queued as a fresh create, as when a refused entry is edited (store.ts).
   * If they deleted it, it leaves the phone. False when nothing was behind it.
   */
  function replaceRefusedCreate(tx: Tx, event: OutboxRow): boolean {
    const later = tx
      .select({ seq: outbox.seq })
      .from(outbox)
      .where(and(eq(outbox.entityId, event.entityId), gt(outbox.seq, event.seq)))
      .get();
    if (!later) return false;
    const row = tx.select().from(entries).where(eq(entries.id, event.entityId)).get()!;
    tx.delete(outbox).where(eq(outbox.entityId, event.entityId)).run();
    if (row.deleted) {
      tx.delete(entries).where(eq(entries.id, event.entityId)).run();
      return true;
    }
    tx.insert(outbox)
      .values({
        eventId: uuidv7(now()),
        entityId: row.id,
        op: 'entry.create',
        payload: { ...newEntryFrom(row) },
        occurredAt: row.occurredAt,
      })
      .run();
    return true;
  }

  /** False when the answer left an event out: its outcome is unknown, so it is queued again. */
  function applyResults(batch: OutboxRow[], response: PushResponse): boolean {
    const results = new Map(response.results.map((r) => [r.eventId, r]));
    const at = now();
    db.transaction((tx) => {
      /** Entries whose refused create was replaced: the answers to their later events are void. */
      const replaced = new Set<string>();
      for (const event of batch) {
        if (replaced.has(event.entityId)) continue;
        const result = results.get(event.eventId);
        const isEntry = event.op !== 'day.no_spend';
        if (!result) {
          tx.update(outbox).set({ status: 'queued' }).where(eq(outbox.seq, event.seq)).run();
          continue;
        }
        if (result.status === 'rejected') {
          // `id_conflict` is the one refusal where the server does have the entry.
          const refusedCreate = event.op === 'entry.create' && result.code !== 'id_conflict';
          if (refusedCreate && replaceRefusedCreate(tx, event)) {
            replaced.add(event.entityId);
            continue;
          }
          tx.update(outbox)
            .set({ status: 'rejected', lastError: result.code })
            .where(eq(outbox.seq, event.seq))
            .run();
          if (isEntry) {
            tx.update(entries)
              .set({ syncState: 'rejected', rejectCode: result.code })
              .where(eq(entries.id, event.entityId))
              .run();
          }
          continue;
        }
        tx.update(outbox)
          .set({ status: 'acked', ackedAt: at, lastError: null })
          .where(eq(outbox.seq, event.seq))
          .run();
        if (!isEntry) continue;
        if (result.status === 'gone') {
          tx.update(entries).set({ deleted: true }).where(eq(entries.id, event.entityId)).run();
        } else {
          // A replayed (duplicate) create reports its first version: never move backwards.
          tx.update(entries)
            .set({
              serverVersion: sql`max(coalesce(${entries.serverVersion}, 0), ${result.entity.version})`,
              changeSeq: sql`max(coalesce(${entries.changeSeq}, 0), ${result.entity.changeSeq})`,
            })
            .where(eq(entries.id, event.entityId))
            .run();
        }
        if (!hasOpenEvents(tx, event.entityId)) {
          tx.update(entries)
            .set({ syncState: 'synced', rejectCode: null })
            .where(and(eq(entries.id, event.entityId), sql`${entries.syncState} != 'rejected'`))
            .run();
        }
      }
      tx.update(syncMeta).set({ lastPushOkAt: at }).run();
    });
    store.saveSnapshot('streak', response.authoritative.streak);
    store.saveSnapshot('coins', response.authoritative.coins);
    store.notify();
    return batch.every((event) => results.has(event.eventId));
  }

  async function push(): Promise<SyncOutcome> {
    let resynced = false;
    for (;;) {
      const batch = nextBatch();
      if (batch.length === 0) {
        batchSize = MAX_BATCH;
        return { state: 'done' };
      }
      setStatus(batch, 'inflight');
      const oldest = Math.min(...batch.map((e) => e.occurredAt));
      let reply;
      try {
        reply = await api.POST('/entries', {
          body: {
            deviceId: deps.deviceId(),
            clientTime: new Date(now()).toISOString(),
            outboxOldestAgeSec: Math.max(0, Math.floor((now() - oldest) / 1000)),
            events: batch.map(toEvent),
          },
        });
      } catch {
        setStatus(batch, 'queued');
        return unreachable(); // unknown outcome, resend the same events
      }
      const { data, response } = reply;
      if (data) {
        if (applyResults(batch, data)) {
          succeeded();
          serverErrors = 0;
          continue;
        }
        serverErrors += 1;
        if (serverErrors >= POISON_AFTER) isolate(nextBatch(), 'no_result');
        return backoff();
      }
      setStatus(batch, 'queued');
      switch (response.status) {
        case 401:
          return { state: 'stopped', reason: 'unauthorized' };
        case 403:
          return { state: 'stopped', reason: 'device_mismatch' };
        case 410: {
          if (resynced) return backoff();
          const outcome = await resync();
          if (outcome.state !== 'done') return outcome;
          resynced = true;
          continue;
        }
        case 413:
          if (batch.length === 1) isolate(batch, 'batch_too_large');
          else batchSize = Math.ceil(batch.length / 2);
          continue;
        case 400:
          isolate(batch, 'invalid_batch');
          continue;
        case 429:
        case 503:
          return backoff(retryAfterMs(response, now()) ?? undefined);
        default:
          serverErrors += 1;
          if (serverErrors >= POISON_AFTER) isolate(batch, `http_${response.status}`);
          return backoff();
      }
    }
  }

  /**
   * Goal deposits (conflict-log 103), one request each, oldest first. The event id is the
   * idempotency key, so a retry after an unknown outcome can't add the money twice.
   */
  async function pushDeposits(): Promise<SyncOutcome> {
    for (;;) {
      const row = db
        .select()
        .from(outbox)
        .where(and(sendable(), eq(outbox.op, 'goal.deposit')))
        .orderBy(outbox.seq)
        .get();
      if (!row) return { state: 'done' };
      const finish = (set: Partial<OutboxRow>) => {
        db.update(outbox).set(set).where(eq(outbox.seq, row.seq)).run();
        depositErrors = 0;
      };
      setStatus([row], 'inflight');
      // One instant for both sides of CL 95: the server reads clientTime, the sheet below reads it too.
      const sentAt = now();
      let reply;
      try {
        reply = await api.POST('/goals/{id}/deposits', {
          params: { path: { id: row.entityId }, header: { 'idempotency-key': row.eventId } },
          body: {
            direction: 'deposit',
            ...(row.payload as { amountPaise: number; depositDate: string }),
            // Both device clocks: over 5 minutes apart is a background deposit (conflict-log 95).
            recordedAt: new Date(row.occurredAt).toISOString(),
            clientTime: new Date(sentAt).toISOString(),
          },
        });
      } catch {
        setStatus([row], 'queued');
        return unreachable();
      }
      const { data, error, response } = reply;
      if (data) {
        finish({ status: 'acked', ackedAt: now(), lastError: null });
        db.update(syncMeta).set({ lastPushOkAt: now() }).run();
        const goals = store.snapshot<Schemas['Goal'][]>('goals')?.value;
        if (goals)
          store.saveSnapshot(
            'goals',
            goals.map((g) => (g.id === data.goal.id ? data.goal : g)),
          );
        const history = store.snapshot<Schemas['GoalDeposit'][]>(`deposits:${row.entityId}`)?.value;
        if (history && !history.some((d) => d.id === data.deposit.id))
          store.saveSnapshot(`deposits:${row.entityId}`, [data.deposit, ...history]);
        succeeded();
        store.notify();
        const crossed = Math.max(0, ...data.milestonesCrossed);
        if (crossed > 0 && sentAt - row.occurredAt <= BACKGROUND_AFTER_MS)
          deps.onMilestone?.({
            milestone: crossed,
            coins: data.coinsAwarded,
            name: data.goal.name,
          });
        continue;
      }
      setStatus([row], 'queued');
      const { status } = response;
      if (status === 401) return { state: 'stopped', reason: 'unauthorized' };
      if (status === 403) return { state: 'stopped', reason: 'device_mismatch' };
      if (status === 408 || status === 429 || status === 503)
        return backoff(retryAfterMs(response, now()));
      if (status >= 500) {
        depositErrors += 1;
        if (depositErrors >= POISON_AFTER) {
          const code = `http_${status}`;
          finish({ status: 'stuck', lastError: code });
          deps.onStuck?.(code);
          store.notify();
        }
        return backoff();
      }
      finish({ status: 'rejected', lastError: error?.error?.code ?? `http_${status}` });
      store.notify();
    }
  }

  /** Applies one page of changes. Local rows with unsent changes keep them (§8). */
  function applyPage(changes: Change[], seen?: Map<string, Change>) {
    db.transaction((tx) => {
      for (const change of changes) {
        seen?.set(change.id, change);
        const local = tx.select().from(entries).where(eq(entries.id, change.id)).get();
        if (change.deleted) {
          if (!local) continue;
          tx.update(entries)
            .set({
              deleted: true,
              serverVersion: change.version,
              changeSeq: change.changeSeq,
              ...(hasOpenEvents(tx, change.id) ? {} : { syncState: 'synced' as const }),
            })
            .where(eq(entries.id, change.id))
            .run();
          continue;
        }
        // Pending edits win until pushed; a local delete is never undone by a pull; a refused edit
        // stays on show until the user fixes or deletes it (§6).
        const settled = local && !local.deleted && local.syncState !== 'rejected';
        if (local && (!settled || hasOpenEvents(tx, change.id))) continue;
        const row = {
          type: change.type,
          amountPaise: change.amountPaise,
          category: change.category,
          incomeKind: change.incomeKind,
          note: change.note,
          entryDate: change.entryDate,
          source: change.source,
          occurredAt: Date.parse(change.occurredAt),
          serverVersion: change.version,
          changeSeq: change.changeSeq,
          deleted: false,
          syncState: 'synced' as const,
          rejectCode: null,
        };
        tx.insert(entries)
          .values({ id: change.id, ...row })
          .onConflictDoUpdate({ target: entries.id, set: row })
          .run();
      }
    });
  }

  /** A resync pulls from the start and leaves the saved cursor to `resync()`. */
  async function pull(full?: Resync): Promise<SyncOutcome> {
    for (;;) {
      const cursor = full ? full.cursor : (meta().pullCursor ?? undefined);
      let reply;
      try {
        reply = await api.GET('/entries', { params: { query: { cursor, limit: PAGE_SIZE } } });
      } catch {
        return unreachable();
      }
      const { data, response } = reply;
      if (!data) {
        if (response.status === 401) return { state: 'stopped', reason: 'unauthorized' };
        if (response.status === 403) return { state: 'stopped', reason: 'device_mismatch' };
        if (response.status === 410 && !full) return resync();
        return backoff(retryAfterMs(response, now()));
      }
      applyPage(data.changes, full?.seen);
      const at = { pullCursor: data.nextCursor, syncEpoch: data.syncEpoch };
      if (full) {
        if (full.windowStart === undefined) full.windowStart = data.windowStart;
        full.cursor = at.pullCursor;
        full.epoch = at.syncEpoch;
      }
      db.update(syncMeta)
        .set({ ...(full ? {} : at), lastPullOkAt: now() })
        .run();
      // A page of a full pull is no progress until all of it is in: that starts over after a failure.
      if (!full) succeeded();
      store.notify();
      if (!data.hasMore) return { state: 'done' };
    }
  }

  /**
   * 410 (cursor expired or sync epoch changed): pull everything again, then reconcile (§13). Entries
   * this phone synced that the server no longer has are pushed again as creates; local deletes the
   * server shows as live are pushed again. Only inside the window the server sent: older entries
   * are left alone, because the server may still have them. The old cursor stays until the
   * reconcile is saved with the new one, so a resync cut short gets 410 again and starts over.
   */
  async function resync(): Promise<SyncOutcome> {
    const seen = new Map<string, Change>();
    const full: Resync = { seen };
    const pulled = await pull(full);
    if (pulled.state !== 'done') return pulled;
    // The window the server states, not the oldest entry it still has: after a restore that lost
    // everything there is no oldest entry (§7, §13). A null window means every date is inside it.
    const windowStart = full.windowStart ?? null;
    const at = now();
    db.transaction((tx) => {
      for (const row of tx.select().from(entries).all()) {
        const server = seen.get(row.id);
        if (row.deleted && server && !server.deleted && row.serverVersion !== null) {
          tx.update(entries).set({ syncState: 'pending' }).where(eq(entries.id, row.id)).run();
          tx.insert(outbox)
            .values({
              eventId: uuidv7(at),
              entityId: row.id,
              op: 'entry.delete',
              baseVersion: server.version,
              occurredAt: at,
            })
            .run();
          continue;
        }
        const lost =
          !server &&
          !row.deleted &&
          row.syncState === 'synced' &&
          (windowStart === null || row.entryDate >= windowStart) &&
          DEVICE_SOURCES.includes(row.source);
        if (!lost) continue;
        // The server lost this entry in the restore, so a new event id is as safe as the old one.
        const payload: Record<string, unknown> = {
          type: row.type,
          amountPaise: row.amountPaise,
          entryDate: row.entryDate,
          source: row.source,
        };
        if (row.category) payload.category = row.category;
        if (row.type === 'income') payload.incomeKind = row.incomeKind;
        if (row.note) payload.note = row.note;
        tx.update(entries)
          .set({ serverVersion: null, changeSeq: null, syncState: 'pending' })
          .where(eq(entries.id, row.id))
          .run();
        tx.insert(outbox)
          .values({
            eventId: uuidv7(at),
            entityId: row.id,
            op: 'entry.create',
            payload,
            // The time the user saved it: occurredAt sets the streak day (offline-sync §10).
            occurredAt: row.occurredAt,
          })
          .run();
      }
      tx.update(syncMeta).set({ pullCursor: full.cursor, syncEpoch: full.epoch }).run();
    });
    store.notify();
    return { state: 'done' };
  }

  async function run(): Promise<SyncOutcome> {
    if (now() >= waitFrom && now() < retryAt) return { state: 'waiting', retryAt };
    // One loop at a time, so these are from a run that failed on the phone, e.g. a full disk.
    db.update(outbox).set({ status: 'queued' }).where(eq(outbox.status, 'inflight')).run();
    const pushed = await push();
    if (pushed.state !== 'done') return pushed;
    const deposited = await pushDeposits();
    if (deposited.state !== 'done') return deposited;
    const pulled = await pull();
    if (pulled.state !== 'done') return pulled;
    succeeded();
    // A resync during the pull may have queued events: push them now.
    return nextBatch().length > 0 ? push() : pulled;
  }

  return {
    sync({ retryNow } = { retryNow: false }) {
      retrySoon ||= retryNow;
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        let outcome: SyncOutcome;
        do {
          if (retrySoon && noAnswer) retryAt = 0;
          again = false;
          retrySoon = false;
          outcome = await run();
          // Back online while a lost request was still timing out: that wait is over too.
        } while (
          again &&
          (outcome.state === 'done' || (outcome.state === 'waiting' && retrySoon && noAnswer))
        );
        return outcome;
      })().finally(() => {
        running = null;
      });
      return running;
    },

    recover() {
      db.update(outbox)
        .set({ status: 'queued' })
        .where(inArray(outbox.status, ['inflight', 'stuck']))
        .run();
    },
  };
}
