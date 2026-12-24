import type { Entry as EntrySchema, EntryTombstone as TombstoneSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { and, asc, between, desc, eq, gt, gte, max, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { bucketCategories, remapsForCycle } from '../categories';
import { liveConfig } from '../config/config-service';
import { cycleAt, getTrackerRow, listCycles } from '../tracker';
import { istToday } from '../tracker/dates';
import { lockUserShared } from '../tracker/lock';
import { entryErrors } from './errors';
import { SYNC_POLICY } from './policy';
import type { EntryRow } from './store';

const { entries } = schema;
type EntryBody = z.infer<typeof EntrySchema>;
type TombstoneBody = z.infer<typeof TombstoneSchema>;

/**
 * Pull cursor (opaque to the phone, §7): sync epoch, last change_seq, when it was issued (cursors
 * older than the tombstone horizon get 410), and, while a first sync is paging, the window start.
 */
const PullCursor = z.object({
  e: z.number().int().positive(),
  s: z.number().int().min(0),
  t: z.number().int(),
  f: z.string().optional(),
});
type PullCursor = z.infer<typeof PullCursor>;

/** Keyset cursor for an older cycle's entries: the last one's day, save time and id. */
const CycleCursor = z.object({ d: z.iso.date(), t: z.iso.datetime(), i: z.uuid() });

const encode = (c: object) => Buffer.from(JSON.stringify(c)).toString('base64url');
function decode<T>(schemaDef: z.ZodType<T>, raw: string): T {
  try {
    return schemaDef.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
  } catch {
    throw errors.invalidRequest();
  }
}

/** `app_config.values.sync_epoch` (offline-sync.md §13; seed 1). */
export async function syncEpoch(db: DbOrTx): Promise<number> {
  const v = (await liveConfig(db))?.values['sync_epoch'];
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 1;
}

export function toEntryBody(r: EntryRow): EntryBody {
  return {
    id: r.id,
    version: r.version,
    changeSeq: r.changeSeq,
    deleted: false,
    type: r.type,
    amountPaise: r.amountPaise,
    category: r.category,
    incomeKind: r.incomeKind,
    note: r.note,
    entryDate: r.entryDate,
    source: r.source,
    occurredAt: r.occurredAt.toISOString(),
    goalId: r.goalId,
    billId: r.billId,
  };
}

function toChange(r: EntryRow): EntryBody | TombstoneBody {
  return r.deleted
    ? { id: r.id, version: r.version, changeSeq: r.changeSeq, deleted: true }
    : toEntryBody(r);
}

/** §7 (Proposed): a first sync starts from the previous cycle. */
async function firstSyncFrom(deps: AppDeps, db: DbOrTx, userId: string): Promise<LocalDate> {
  const today = istToday(deps.clock);
  const tracker = await getTrackerRow(db, userId);
  if (!tracker) return today;
  return cycleAt(tracker, addDays(cycleAt(tracker, today).start, -1)).start;
}

/**
 * GET /entries (offline-sync.md §7): changes after the cursor in change_seq order, tombstones
 * included. It holds the user lock in shared form, so no push is half-done while it reads and the
 * cursor never passes a change still to commit.
 */
export async function pullEntries(
  deps: AppDeps,
  userId: string,
  query: { cursor?: string | undefined; limit: number },
) {
  const now = deps.clock.now();
  return deps.db.transaction(async (tx) => {
    await lockUserShared(tx, userId);
    const epoch = await syncEpoch(tx);
    let after = 0;
    let window: string | null;
    if (query.cursor === undefined) {
      window = await firstSyncFrom(deps, tx, userId);
    } else {
      const c: PullCursor = decode(PullCursor, query.cursor);
      if (c.e !== epoch || now.getTime() - c.t > SYNC_POLICY.tombstoneHorizonMs) {
        throw entryErrors.cursorExpired();
      }
      after = c.s;
      window = c.f ?? null;
    }
    const rows = await tx
      .select()
      .from(entries)
      .where(
        and(
          eq(entries.userId, userId),
          gt(entries.changeSeq, after),
          window === null ? undefined : gte(entries.entryDate, window),
        ),
      )
      .orderBy(asc(entries.changeSeq))
      .limit(query.limit + 1);
    const page = rows.slice(0, query.limit);
    const hasMore = rows.length > query.limit;
    let seq = page.at(-1)?.changeSeq ?? after;
    if (window !== null && !hasMore) {
      // First sync done: carry on after everything already committed; older rows stay unsent.
      const [top] = await tx
        .select({ seq: max(entries.changeSeq) })
        .from(entries)
        .where(eq(entries.userId, userId));
      seq = Math.max(seq, top?.seq ?? 0);
    }
    const next: PullCursor = {
      e: epoch,
      s: seq,
      t: now.getTime(),
      ...(window !== null && hasMore ? { f: window } : {}),
    };
    return {
      changes: page.map(toChange),
      nextCursor: encode(next),
      hasMore,
      syncEpoch: epoch,
      windowStart: window,
    };
  });
}

/**
 * GET /cycles/{start}/entries: an older cycle's live entries (§3 retention), newest day first, then
 * by when each was saved, as the app sorts this cycle. An edit doesn't move an entry within its day,
 * so one made between two pages can't hide it.
 */
export async function cycleEntries(
  deps: AppDeps,
  userId: string,
  start: string,
  query: { cursor?: string | undefined; limit: number },
) {
  const { cycles } = await listCycles(deps, deps.db, userId);
  const cycle = cycles.find((c) => c.start === start);
  if (!cycle) throw errors.notFound();
  const after = query.cursor === undefined ? null : decode(CycleCursor, query.cursor);
  const rows = await deps.db
    .select()
    .from(entries)
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.deleted, false),
        between(entries.entryDate, cycle.start, cycle.end),
        after === null
          ? undefined
          : sql`(${entries.entryDate}, ${entries.occurredAt}, ${entries.id}) < (${after.d}::date, ${after.t}::timestamptz, ${after.i}::uuid)`,
      ),
    )
    .orderBy(desc(entries.entryDate), desc(entries.occurredAt), desc(entries.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  // Owner B3: which categories were in each bucket that month, so a bucket's See entries
  // matches its bar (the map it closed with; today's for the open cycle).
  const remaps = await remapsForCycle(deps.db, userId, cycle.start, cycle.status === 'open');
  return {
    entries: page.map(toEntryBody),
    nextCursor:
      rows.length > query.limit && last
        ? encode({ d: last.entryDate, t: last.occurredAt.toISOString(), i: last.id })
        : null,
    bucketCategories: bucketCategories(remaps),
  };
}
