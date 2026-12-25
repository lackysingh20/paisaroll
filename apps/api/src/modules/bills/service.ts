import type { Bill as BillSchema, BillInput, MarkBillPaidRequest } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { addDays, entryDateStatus, type LocalDate } from '@paisaroll/engine';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { stableId } from '../../core/stable-id';
import { coinErrors } from '../coins';
import { applyLateEntries } from '../cycle-close/late';
import { clearNoSpendMarks, insertBillEntry, toEntryBody, type EntryRow } from '../entries';
import { getTrackerRow } from '../tracker';
import { istDateOf, istToday } from '../tracker/dates';
import { trackerErrors } from '../tracker/errors';
import { lockUser } from '../tracker/lock';
import { billErrors } from './errors';
import { billState, unpaidDueDates, type BillTerms, type SettledOccurrence } from './occurrences';

const { bills, billOccurrences, entries } = schema;
type BillRow = typeof bills.$inferSelect;
type BillBody = z.infer<typeof BillSchema>;
type BillFields = z.infer<typeof BillInput>;

const termsOf = (b: BillRow): BillTerms => ({
  dueDay: b.dueDay,
  repeatsMonthly: b.repeatsMonthly,
  startsOn: istDateOf(b.createdAt),
});

async function activeBills(db: DbOrTx, userId: string): Promise<BillRow[]> {
  return db
    .select()
    .from(bills)
    .where(and(eq(bills.userId, userId), isNull(bills.deletedAt)));
}

async function ownBill(db: DbOrTx, userId: string, id: string): Promise<BillRow> {
  const [row] = await db
    .select()
    .from(bills)
    .where(and(eq(bills.id, id), eq(bills.userId, userId), isNull(bills.deletedAt)))
    .limit(1);
  if (!row) throw errors.notFound();
  return row;
}

/** Paid and skipped due dates per bill. An `unpaid` row (a reminder job's) settles nothing. */
async function settledRows(
  db: DbOrTx,
  billIds: string[],
): Promise<Map<string, SettledOccurrence[]>> {
  const out = new Map<string, SettledOccurrence[]>();
  if (billIds.length === 0) return out;
  const rows = await db
    .select()
    .from(billOccurrences)
    .where(and(inArray(billOccurrences.billId, billIds), ne(billOccurrences.status, 'unpaid')));
  for (const r of rows) {
    const list = out.get(r.billId) ?? [];
    list.push({
      dueDate: r.dueDate as LocalDate,
      status: r.status as SettledOccurrence['status'],
      settledOn: istDateOf(r.settledAt!),
    });
    out.set(r.billId, list);
  }
  return out;
}

function billBody(b: BillRow, rows: readonly SettledOccurrence[], today: LocalDate): BillBody {
  const { current, nextDueDate } = billState(termsOf(b), rows, today);
  return {
    id: b.id,
    name: b.name,
    amountPaise: b.amountPaise,
    dueDay: b.dueDay,
    repeatsMonthly: b.repeatsMonthly,
    category: b.category as BillBody['category'],
    remind: b.remind,
    source: b.source,
    nextDueDate,
    current,
  };
}

async function bodyOf(db: DbOrTx, deps: AppDeps, b: BillRow): Promise<BillBody> {
  return billBody(b, (await settledRows(db, [b.id])).get(b.id) ?? [], istToday(deps.clock));
}

/** GET /bills: unpaid first, then by due date (PRD §6.16). */
export async function listBills(deps: AppDeps, userId: string) {
  const rows = await activeBills(deps.db, userId);
  const settled = await settledRows(
    deps.db,
    rows.map((b) => b.id),
  );
  const today = istToday(deps.clock);
  const list = rows.map((b) => billBody(b, settled.get(b.id) ?? [], today));
  list.sort(
    (a, b) =>
      Number(a.current.status !== 'unpaid') - Number(b.current.status !== 'unpaid') ||
      a.current.dueDate.localeCompare(b.current.dueDate) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );
  return { bills: list };
}

/**
 * POST /bills (PRD §6.17). The same `Idempotency-Key` returns the bill it made (api.md rule 8), as
 * it is now if it was edited since.
 */
export async function createBill(
  deps: AppDeps,
  userId: string,
  key: string | undefined,
  body: BillFields,
) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const id = key && stableId(`bill:${userId}:${key}`);
    if (id) {
      const [prior] = await tx.select().from(bills).where(eq(bills.id, id)).limit(1);
      if (prior) {
        const edited = prior.updatedAt.getTime() !== prior.createdAt.getTime();
        const same = (Object.keys(body) as (keyof BillFields)[]).every((k) => prior[k] === body[k]);
        if (!edited && !same) throw coinErrors.idempotencyKeyReused();
        return bodyOf(tx, deps, prior);
      }
    }
    const now = deps.clock.now();
    const [row] = await tx
      .insert(bills)
      .values({ id, userId, ...body, createdAt: now, updatedAt: now })
      .returning();
    return billBody(row!, [], istToday(deps.clock));
  });
}

/** PATCH /bills/{id}. Only the fields sent change: the contract's `BillUpdate` has no defaults. */
export async function updateBill(
  deps: AppDeps,
  userId: string,
  id: string,
  body: Partial<BillFields>,
) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const bill = await ownBill(tx, userId, id);
    if (Object.keys(body).length === 0) return bodyOf(tx, deps, bill);
    const [row] = await tx
      .update(bills)
      .set({ ...body, updatedAt: deps.clock.now() })
      .where(eq(bills.id, id))
      .returning();
    return bodyOf(tx, deps, row!);
  });
}

/** DELETE /bills/{id}. Entries it created keep their link (categories.md §8.5). */
export async function deleteBill(deps: AppDeps, userId: string, id: string) {
  await deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    await ownBill(tx, userId, id);
    const now = deps.clock.now();
    await tx.update(bills).set({ deletedAt: now, updatedAt: now }).where(eq(bills.id, id));
  });
}

function sameRequest(prior: EntryRow, billId: string, body: z.infer<typeof MarkBillPaidRequest>) {
  const spend = body.record === 'spend';
  return (
    prior.billId === billId &&
    prior.type === (spend ? 'expense' : 'card_bill_payment') &&
    (body.amountPaise === undefined || prior.amountPaise === body.amountPaise) &&
    (body.category === undefined || !spend || prior.category === body.category) &&
    (body.paidOn === undefined || prior.entryDate === body.paidOn)
  );
}

async function settle(
  tx: Tx,
  billId: string,
  dueDate: LocalDate,
  status: 'paid' | 'skipped',
  at: Date,
  entryId: string | null,
) {
  await tx
    .insert(billOccurrences)
    .values({ billId, dueDate, status, settledAt: at, entryId })
    .onConflictDoUpdate({
      target: [billOccurrences.billId, billOccurrences.dueDate],
      set: { status, settledAt: at, entryId },
    });
}

/**
 * POST /bills/{id}/paid (PRD §6.16; categories.md §8.5). A spend in the bill's category, or a
 * `card_bill_payment` record that leaves the balance alone. A spend clears that day's no-spend mark
 * (CL 70). Needs the tracker: the date must be in this cycle or the late-entry window (CL 63).
 */
export async function markBillPaid(
  deps: AppDeps,
  userId: string,
  id: string,
  key: string,
  body: z.infer<typeof MarkBillPaidRequest>,
) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const bill = await ownBill(tx, userId, id);
    const entryId = stableId(`bill-paid:${userId}:${key}`);
    const [prior] = await tx
      .select()
      .from(entries)
      .where(and(eq(entries.id, entryId), eq(entries.userId, userId)))
      .limit(1);
    if (prior) {
      if (!sameRequest(prior, id, body)) throw coinErrors.idempotencyKeyReused();
      return { bill: await bodyOf(tx, deps, bill), entry: toEntryBody(prior) };
    }

    const tracker = await getTrackerRow(tx, userId);
    if (!tracker) throw trackerErrors.notSetUp();
    const today = istToday(deps.clock);
    const rows = (await settledRows(tx, [id])).get(id) ?? [];
    const { current } = billState(termsOf(bill), rows, today);
    if (current.status !== 'unpaid') throw billErrors.alreadySettled();
    const paidOn = (body.paidOn ?? today) as LocalDate;
    const window = entryDateStatus(paidOn, today, tracker.salaryDay);
    if (window === 'entry_date_in_future') throw errors.invalidRequest();
    if (window === 'cycle_closed') throw billErrors.cycleClosed();

    const now = deps.clock.now();
    const spend = body.record === 'spend';
    const entry = await insertBillEntry(tx, {
      id: entryId,
      userId,
      billId: id,
      type: spend ? 'expense' : 'card_bill_payment',
      amountPaise: body.amountPaise ?? bill.amountPaise,
      category: spend ? (body.category ?? bill.category) : null,
      // PROPOSED: the bill's name, so the spend reads "Rent" in the list.
      note: bill.name,
      entryDate: paidOn,
      at: now,
    });
    await settle(tx, id, current.dueDate, 'paid', now, entryId);
    if (spend) await clearNoSpendMarks(tx, deps, userId, [paidOn], now);
    if (window === 'late_closed') await applyLateEntries(tx, deps, userId, [paidOn]);
    return {
      bill: billBody(
        bill,
        [...rows, { dueDate: current.dueDate, status: 'paid', settledOn: today }],
        today,
      ),
      entry: toEntryBody(entry),
    };
  });
}

/** POST /bills/{id}/skip: "Skip this month" settles the current due date with no entry. */
export async function skipBill(deps: AppDeps, userId: string, id: string) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const bill = await ownBill(tx, userId, id);
    const today = istToday(deps.clock);
    const rows = (await settledRows(tx, [id])).get(id) ?? [];
    const { current } = billState(termsOf(bill), rows, today);
    if (current.status !== 'unpaid') throw billErrors.alreadySettled();
    await settle(tx, id, current.dueDate, 'skipped', deps.clock.now(), null);
    return billBody(
      bill,
      [...rows, { dueDate: current.dueDate, status: 'skipped', settledOn: today }],
      today,
    );
  });
}

/**
 * The bills a user ticked when applying a statement (PRD §6.15): source `statement`, repeating
 * monthly with reminders on, editable like any bill. The caller holds the user lock.
 */
export async function createStatementBills(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  statementId: string,
  found: readonly {
    name: string;
    amountPaise: number;
    dayOfMonth: number;
    category: BillRow['category'];
  }[],
): Promise<void> {
  if (found.length === 0) return;
  const now = deps.clock.now();
  await tx.insert(bills).values(
    found.map((b) => ({
      userId,
      name: b.name,
      amountPaise: b.amountPaise,
      dueDay: b.dayOfMonth,
      category: b.category,
      source: 'statement' as const,
      statementId,
      createdAt: now,
      updatedAt: now,
    })),
  );
}

/** "Delete data from this statement" (consents §4.9): the bills it created are deleted. */
export async function deleteStatementBills(
  tx: Tx,
  deps: AppDeps,
  userId: string,
  statementId: string,
): Promise<void> {
  const now = deps.clock.now();
  await tx
    .update(bills)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(eq(bills.userId, userId), eq(bills.statementId, statementId), isNull(bills.deletedAt)),
    );
}

/** The user's bills and what is settled of them, for `unpaidTotal` and `unpaidList`. */
export async function billsWithSettled(db: DbOrTx, userId: string) {
  const rows = await activeBills(db, userId);
  const settled = await settledRows(
    db,
    rows.map((b) => b.id),
  );
  return { rows, settled };
}
export type BillsWithSettled = Awaited<ReturnType<typeof billsWithSettled>>;

/** Unpaid bills due in [from, before), for left until salary (PRD §6.18 rule 6). */
export function unpaidTotal(
  { rows, settled }: BillsWithSettled,
  from: LocalDate,
  before: LocalDate,
): number {
  return rows.reduce(
    (sum, b) =>
      sum +
      b.amountPaise * unpaidDueDates(termsOf(b), settled.get(b.id) ?? [], from, before).length,
    0,
  );
}

interface UnpaidBill {
  name: string;
  amountPaise: number;
  dueDate: LocalDate;
}

/** The unpaid bills due in [from, before), soonest first, for the check-in's "Coming up". */
export async function unpaidBillsList(
  db: DbOrTx,
  userId: string,
  from: LocalDate,
  before: LocalDate,
): Promise<UnpaidBill[]> {
  return unpaidList(await billsWithSettled(db, userId), from, before);
}

export function unpaidList(
  { rows, settled }: BillsWithSettled,
  from: LocalDate,
  before: LocalDate,
): UnpaidBill[] {
  return rows
    .flatMap((b) =>
      unpaidDueDates(termsOf(b), settled.get(b.id) ?? [], from, before).map((dueDate) => ({
        name: b.name,
        amountPaise: b.amountPaise,
        dueDate,
      })),
    )
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
}

/**
 * Bills with reminders on and an unpaid occurrence due on `day`, for the 10:00 reminders
 * (notifications §2.2).
 */
export async function billsDueOn(
  db: DbOrTx,
  userId: string,
  day: LocalDate,
): Promise<{ id: string; name: string }[]> {
  const rows = await activeBills(db, userId);
  const settled = await settledRows(
    db,
    rows.map((b) => b.id),
  );
  return rows
    .filter(
      (b) =>
        b.remind &&
        unpaidDueDates(termsOf(b), settled.get(b.id) ?? [], day, addDays(day, 1)).length > 0,
    )
    .map((b) => ({ id: b.id, name: b.name }));
}

/**
 * The bill's name while its occurrence on `day` is still unpaid and reminders are on, else null: a
 * reminder is dropped once the bill is marked paid, skipped, deleted or muted (notifications G5).
 */
export async function unpaidBillName(db: DbOrTx, userId: string, billId: string, day: LocalDate) {
  const due = await billsDueOn(db, userId, day);
  return due.find((b) => b.id === billId)?.name ?? null;
}
