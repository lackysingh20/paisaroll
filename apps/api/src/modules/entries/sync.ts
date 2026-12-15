import type {
  EntryPatch as EntryPatchSchema,
  NewEntry as NewEntrySchema,
  PushEntriesRequest,
  PushEntriesResponse,
  PushResult as PushResultSchema,
  SyncEvent as SyncEventSchema,
  SyncRejectCode,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import {
  cycleOf,
  entryDateStatus,
  type LocalDate,
  noSpendCheck,
  noSpendHero,
} from '@paisaroll/engine';
import { and, between, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { AuthContext } from '../../core/http';
import { MINUTE_MS } from '../../core/clock';
import type { Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { enforceLimit } from '../../core/rate-limit';
import { grantBadge } from '../badges';
import { award, coinsNow, reverseEarn } from '../coins';
import { streakNow } from '../streaks';
import { getTrackerRow, type TrackerRow } from '../tracker';
import { istDateOf, istToday } from '../tracker/dates';
import { lockUser } from '../tracker/lock';
import { entryErrors } from './errors';
import { ENTRY_POLICY, SYNC_POLICY } from './policy';
import { loggedDayOf, type EntryRow } from './store';
import { correctedSaveTime } from './time';

const { entries, syncEvents, noSpendDays, coinLedger, monthlySummaries } = schema;
type PushBody = z.infer<typeof PushEntriesRequest>;
type PushResponse = z.infer<typeof PushEntriesResponse>;
type SyncEvent = z.infer<typeof SyncEventSchema>;
type NewEntry = z.infer<typeof NewEntrySchema>;
type EntryPatch = z.infer<typeof EntryPatchSchema>;
type PushResult = z.infer<typeof PushResultSchema>;
type RejectCode = z.infer<typeof SyncRejectCode>;
type EntityRef = { id: string; version: number; changeSeq: number };
type Outcome =
  | { status: 'applied'; entity: EntityRef }
  | { status: 'rejected'; code: RejectCode }
  | { status: 'gone'; entityId: string };

/** A permanent refusal of one event (offline-sync.md §6 step 2.2); thrown before any write. */
class Rejected extends Error {
  readonly code: RejectCode;
  constructor(code: RejectCode) {
    super(code);
    this.code = code;
  }
}

interface Ctx {
  userId: string;
  /** Entry dates in the just-closed cycle that the event being applied touches (CL 63). */
  lateDates?: string[];
  tracker: TrackerRow | null;
  /** When the server received the batch, and the device clock at send (§9). */
  receivedAt: Date;
  clientTime: Date;
  /** The IST day the server received the batch: the entry-date window's "today". */
  today: LocalDate;
}

const nextChangeSeq = sql`nextval('entry_change_seq')`;
/** Server-made rows the phone can't change (§8); statement rows allow these corrections only. */
const READ_ONLY_TYPES: readonly EntryRow['type'][] = [
  'salary',
  'card_bill_payment',
  'goal_deposit',
];
const READ_ONLY_SOURCES: readonly EntryRow['source'][] = ['system', 'bill'];
const STATEMENT_FIELDS: readonly (keyof EntryPatch)[] = ['amountPaise', 'category', 'note'];

/**
 * POST /entries (offline-sync.md §6): each event in array order, in its own transaction under the
 * user lock; a replayed event id returns its stored outcome. Then the streak and coins the batch
 * may have moved are worked out and returned.
 */
export async function pushEntries(
  deps: AppDeps,
  auth: AuthContext,
  body: PushBody,
): Promise<PushResponse> {
  if (body.deviceId !== auth.installId) throw entryErrors.deviceMismatch();
  const { userId } = auth;
  await enforceLimit(deps.db, deps.clock, `sync-push:${userId}`, {
    limit: SYNC_POLICY.pushesPerMinute,
    windowMs: MINUTE_MS,
  });
  const receivedAt = deps.clock.now();
  const base = { userId, receivedAt, clientTime: new Date(body.clientTime) };
  const results: PushResult[] = [];
  for (const event of body.events) {
    results.push(
      await deps.db.transaction(async (tx) => {
        await lockUser(tx, userId);
        const ctx: Ctx = {
          ...base,
          tracker: await getTrackerRow(tx, userId),
          today: istDateOf(receivedAt),
        };
        return processEvent(tx, deps, ctx, event);
      }),
    );
  }
  const authoritative = await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const streak = await streakNow(tx, deps, userId);
    return { streak, coins: await coinsNow(tx, deps, userId) };
  });
  return { serverTime: deps.clock.now().toISOString(), results, authoritative };
}

async function processEvent(
  tx: Tx,
  deps: AppDeps,
  ctx: Ctx,
  event: SyncEvent,
): Promise<PushResult> {
  const [seen] = await tx
    .select()
    .from(syncEvents)
    .where(eq(syncEvents.eventId, event.eventId))
    .limit(1);
  if (seen) {
    // Another user's event id: refuse without saying more, and store nothing (the id is taken).
    if (seen.userId !== ctx.userId) {
      return { eventId: event.eventId, status: 'rejected', code: 'id_conflict' };
    }
    return replayOf(seen);
  }

  let outcome: Outcome;
  ctx.lateDates = [];
  try {
    outcome = await apply(tx, deps, ctx, event);
    if (outcome.status === 'applied') await markLateEntries(tx, deps, ctx.userId, ctx.lateDates);
  } catch (e) {
    if (!(e instanceof Rejected)) throw e;
    outcome = { status: 'rejected', code: e.code };
  }
  await tx.insert(syncEvents).values({
    eventId: event.eventId,
    userId: ctx.userId,
    op: event.op,
    entityId: event.entityId,
    status: outcome.status,
    rejectCode: outcome.status === 'rejected' ? outcome.code : null,
    entityVersion: outcome.status === 'applied' ? outcome.entity.version : null,
    changeSeq: outcome.status === 'applied' ? outcome.entity.changeSeq : null,
    receivedAt: ctx.receivedAt,
  });
  return resultOf(event.eventId, outcome);
}

function resultOf(eventId: string, o: Outcome): PushResult {
  if (o.status === 'applied') return { eventId, status: 'applied', entity: o.entity };
  if (o.status === 'rejected') return { eventId, status: 'rejected', code: o.code };
  return { eventId, status: 'gone' };
}

/** A replay changes nothing and answers with the first outcome (§4). */
function replayOf(seen: typeof syncEvents.$inferSelect): PushResult {
  if (seen.status === 'applied') {
    return {
      eventId: seen.eventId,
      status: 'duplicate',
      entity: { id: seen.entityId, version: seen.entityVersion!, changeSeq: seen.changeSeq! },
    };
  }
  if (seen.status === 'rejected') {
    return { eventId: seen.eventId, status: 'rejected', code: seen.rejectCode as RejectCode };
  }
  return { eventId: seen.eventId, status: 'gone' };
}

async function apply(tx: Tx, deps: AppDeps, ctx: Ctx, event: SyncEvent): Promise<Outcome> {
  if (!ctx.tracker) throw new Rejected('tracker_not_set_up');
  switch (event.op) {
    case 'entry.create':
      return create(tx, deps, ctx, ctx.tracker, event);
    case 'entry.update':
      return update(tx, deps, ctx, ctx.tracker, event);
    case 'entry.delete':
      return remove(tx, ctx, ctx.tracker, event);
    case 'day.no_spend':
      return markNoSpend(tx, deps, ctx, event);
  }
}

/** §9 table and CL 63: the future is refused; a cycle closed more than 7 days ago is closed. */
function checkEntryDate(entryDate: string, tracker: TrackerRow, ctx: Ctx) {
  const status = entryDateStatus(entryDate as LocalDate, ctx.today, tracker.salaryDay);
  if (status === 'entry_date_in_future' || status === 'cycle_closed') throw new Rejected(status);
  if (status === 'late_closed') ctx.lateDates?.push(entryDate);
}

/**
 * A late entry accepted for the just-closed cycle (CL 63) marks its monthly read "Updated with late
 * entries" (PRD §8.9; engine-spec §13.7 rule 5). The read's four stats are worked out again when it
 * is opened; its money type and grade stay locked.
 */
async function markLateEntries(tx: Tx, deps: AppDeps, userId: string, dates: readonly string[]) {
  for (const d of new Set(dates)) {
    await tx
      .update(monthlySummaries)
      .set({ updatedWithLateEntries: true, updatedAt: deps.clock.now() })
      .where(
        and(
          eq(monthlySummaries.userId, userId),
          lte(monthlySummaries.cycleStart, d),
          gte(monthlySummaries.cycleEnd, d),
        ),
      );
  }
}

/** categories.md §8.3: a refund names the category it came back to. */
function checkRefund(incomeKind: string | null | undefined, category: string | null | undefined) {
  if (incomeKind === 'refund' && !category) throw new Rejected('invalid_entry');
}

async function create(
  tx: Tx,
  deps: AppDeps,
  ctx: Ctx,
  tracker: TrackerRow,
  event: Extract<SyncEvent, { op: 'entry.create' }>,
): Promise<Outcome> {
  const p: NewEntry = event.payload;
  const [taken] = await tx
    .select({ id: entries.id })
    .from(entries)
    .where(eq(entries.id, event.entityId))
    .limit(1);
  if (taken) throw new Rejected('id_conflict');
  checkEntryDate(p.entryDate, tracker, ctx);
  if (p.type === 'income') checkRefund(p.incomeKind, p.category);
  if (p.type === 'investment' && !ENTRY_POLICY.investmentEntries) {
    throw new Rejected('invalid_entry');
  }

  const occurredAt = new Date(event.occurredAt);
  const [row] = await tx
    .insert(entries)
    .values({
      id: event.entityId,
      userId: ctx.userId,
      type: p.type,
      amountPaise: p.amountPaise,
      category: p.type === 'investment' ? null : (p.category ?? null),
      incomeKind: p.type === 'income' ? p.incomeKind : null,
      note: p.note ?? null,
      entryDate: p.entryDate,
      source: p.source,
      occurredAt,
      occurredAtCorrected: correctedSaveTime(occurredAt, ctx.clientTime, ctx.receivedAt),
      receivedAt: ctx.receivedAt,
      updatedAt: ctx.receivedAt,
    })
    .returning({ id: entries.id, version: entries.version, changeSeq: entries.changeSeq });
  if (p.type === 'expense')
    await clearNoSpendMark(tx, deps, ctx.userId, p.entryDate, ctx.receivedAt);
  return { status: 'applied', entity: row! };
}

async function ownEntry(tx: Tx, ctx: Ctx, id: string): Promise<EntryRow> {
  const [row] = await tx
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), eq(entries.userId, ctx.userId)))
    .limit(1);
  // An id that isn't this user's entry is unknown to them (Proposed: rejected, not `gone`).
  if (!row) throw new Rejected('invalid_entry');
  return row;
}

function isReadOnly(row: EntryRow) {
  return READ_ONLY_TYPES.includes(row.type) || READ_ONLY_SOURCES.includes(row.source);
}

/**
 * §8: the patch's fields overwrite in arrival order and the others keep the server value
 * (field-level last writer wins), whatever the base version. After a tombstone the entry is gone.
 */
async function update(
  tx: Tx,
  deps: AppDeps,
  ctx: Ctx,
  tracker: TrackerRow,
  event: Extract<SyncEvent, { op: 'entry.update' }>,
): Promise<Outcome> {
  const row = await ownEntry(tx, ctx, event.entityId);
  if (row.deleted) return { status: 'gone', entityId: row.id };
  const p = event.payload;
  const fields = Object.keys(p) as (keyof EntryPatch)[];
  if (isReadOnly(row)) throw new Rejected('read_only_entry');
  if (row.source === 'statement' && fields.some((f) => !STATEMENT_FIELDS.includes(f))) {
    throw new Rejected('read_only_entry');
  }
  const merged = {
    amountPaise: p.amountPaise ?? row.amountPaise,
    category: p.category ?? row.category,
    incomeKind: p.incomeKind ?? row.incomeKind,
    note: p.note === undefined ? row.note : p.note,
    entryDate: p.entryDate ?? row.entryDate,
  };
  if (row.type !== 'income' && p.incomeKind !== undefined) throw new Rejected('invalid_entry');
  if (row.type === 'investment' && p.category !== undefined) throw new Rejected('invalid_entry');
  if (row.type === 'income') checkRefund(merged.incomeKind, merged.category);
  // Both the date it had and the date it moves to must be open (Proposed).
  checkEntryDate(row.entryDate, tracker, ctx);
  checkEntryDate(merged.entryDate, tracker, ctx);

  const [saved] = await tx
    .update(entries)
    .set({
      ...merged,
      version: row.version + 1,
      changeSeq: nextChangeSeq,
      updatedAt: ctx.receivedAt,
    })
    .where(eq(entries.id, row.id))
    .returning({ id: entries.id, version: entries.version, changeSeq: entries.changeSeq });
  if (row.type === 'expense' && merged.entryDate !== row.entryDate) {
    await clearNoSpendMark(tx, deps, ctx.userId, merged.entryDate, ctx.receivedAt);
  }
  return { status: 'applied', entity: saved! };
}

/** §8: a delete leaves a tombstone; a second delete of the same entry finds it gone. */
async function remove(
  tx: Tx,
  ctx: Ctx,
  tracker: TrackerRow,
  event: Extract<SyncEvent, { op: 'entry.delete' }>,
): Promise<Outcome> {
  const row = await ownEntry(tx, ctx, event.entityId);
  if (row.deleted) return { status: 'gone', entityId: row.id };
  if (isReadOnly(row)) throw new Rejected('read_only_entry');
  checkEntryDate(row.entryDate, tracker, ctx);
  const [saved] = await tx
    .update(entries)
    .set({
      deleted: true,
      deletedAt: ctx.receivedAt,
      version: row.version + 1,
      changeSeq: nextChangeSeq,
      updatedAt: ctx.receivedAt,
    })
    .where(eq(entries.id, row.id))
    .returning({ id: entries.id, version: entries.version, changeSeq: entries.changeSeq });
  return { status: 'applied', entity: saved! };
}

/**
 * "No spend today" (CL 33; §5.1; engine-spec §12.3): only for the day it was logged, only while
 * that day has no expense, once a day. Earns the no-spend coins under the engine's limits.
 */
/** No-Spend Hero: 8 marks still standing in one cycle; a cleared day never counts (CL 33, CL 75). */
async function grantNoSpendHero(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  day: LocalDate,
  salaryDay: TrackerRow['salaryDay'],
) {
  const cycle = cycleOf(day, salaryDay);
  const marks = await tx
    .select({ day: noSpendDays.day })
    .from(noSpendDays)
    .where(
      and(
        eq(noSpendDays.userId, userId),
        isNull(noSpendDays.cancelledAt),
        between(noSpendDays.day, cycle.start, cycle.end),
      ),
    );
  if (
    noSpendHero(
      marks.map((m) => m.day as LocalDate),
      cycle,
    )
  ) {
    await grantBadge(tx, deps, userId, 'no_spend_hero', cycle.start);
  }
}

async function markNoSpend(
  tx: Tx,
  deps: AppDeps,
  ctx: Ctx,
  event: Extract<SyncEvent, { op: 'day.no_spend' }>,
): Promise<Outcome> {
  const day = event.payload.day as LocalDate;
  const occurredAt = new Date(event.occurredAt);
  const occurredAtCorrected = correctedSaveTime(occurredAt, ctx.clientTime, ctx.receivedAt);
  const loggedOn = loggedDayOf({ occurredAt, occurredAtCorrected, receivedAt: ctx.receivedAt });
  const spends = await tx
    .select({ entryDate: entries.entryDate })
    .from(entries)
    .where(
      and(
        eq(entries.userId, ctx.userId),
        eq(entries.type, 'expense'),
        eq(entries.deleted, false),
        eq(entries.entryDate, day),
      ),
    );
  const check = noSpendCheck({
    day,
    today: loggedOn,
    expenseDays: spends.map((s) => s.entryDate as LocalDate),
  });
  if (!check.ok) throw new Rejected(check.reason === 'not_today' ? 'not_today' : 'day_has_entries');
  const [marked] = await tx
    .select({ id: noSpendDays.id })
    .from(noSpendDays)
    .where(and(eq(noSpendDays.userId, ctx.userId), eq(noSpendDays.day, day)))
    .limit(1);
  if (marked) throw new Rejected('already_marked');
  const [taken] = await tx
    .select({ id: noSpendDays.id })
    .from(noSpendDays)
    .where(eq(noSpendDays.id, event.entityId))
    .limit(1);
  if (taken) throw new Rejected('id_conflict');

  await tx.insert(noSpendDays).values({
    id: event.entityId,
    userId: ctx.userId,
    day,
    occurredAtCorrected,
    createdAt: ctx.receivedAt,
  });
  await award(tx, deps, ctx.userId, {
    reason: 'no_spend_day',
    on: day,
    awardKey: `no_spend_day:${day}`,
  });
  await grantNoSpendHero(tx, deps, ctx.userId, day, ctx.tracker!.salaryDay);
  // The contract's entity ref needs a sequence position; a marker takes one (pulls skip the gap).
  const seq = await tx.execute<{ seq: string }>(sql`select ${nextChangeSeq} as seq`);
  return {
    status: 'applied',
    entity: { id: event.entityId, version: 1, changeSeq: Number(seq.rows[0]!.seq) },
  };
}

/**
 * engine-spec §12.3 rule 4 (Proposed): an expense dated on a marked day clears the mark and takes
 * back that day's no-spend coins under CL 34 (only what is unspent). The streak day stays.
 */
export async function clearNoSpendMark(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  day: string,
  at: Date,
) {
  const [mark] = await tx
    .select({ id: noSpendDays.id })
    .from(noSpendDays)
    .where(
      and(
        eq(noSpendDays.userId, userId),
        eq(noSpendDays.day, day),
        isNull(noSpendDays.cancelledAt),
      ),
    )
    .limit(1);
  if (!mark) return;
  await tx.update(noSpendDays).set({ cancelledAt: at }).where(eq(noSpendDays.id, mark.id));
  const [earned] = await tx
    .select({ id: coinLedger.id })
    .from(coinLedger)
    .where(and(eq(coinLedger.userId, userId), eq(coinLedger.awardKey, `no_spend_day:${day}`)))
    .limit(1);
  if (!earned) return;
  await reverseEarn(tx, deps, userId, {
    earnId: earned.id,
    on: istToday(deps.clock),
    detail: 'no_spend_cleared',
    awardKey: `reversal:${earned.id}`,
  });
}
