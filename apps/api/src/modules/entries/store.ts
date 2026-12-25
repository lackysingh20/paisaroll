import { schema } from '@paisaroll/db';
import { addDays, type LocalDate, type Paise, type TrackerEntry } from '@paisaroll/engine';
import { and, between, eq, gte, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { DbOrTx, Tx } from '../../core/db';
import { CATEGORIES, rollUpByBucket, type Bucket, type Category, type Remaps } from '../categories';
import { istDateOf, istMidnight } from '../tracker/dates';
import { ENTRY_POLICY, SYNC_POLICY } from './policy';

const { entries, goals, noSpendDays } = schema;
export type EntryRow = typeof entries.$inferSelect;

/**
 * The IST day an entry was logged, for the streak and the salary-credit look-back (offline-sync.md
 * §9; engine-spec §12.2 rule 2): the day of the clock-corrected save time, or the day the server
 * received it when the device clock was off by more than 10 minutes or the entry arrived more than
 * 48 hours after it was saved. Never the entry date, so backdating can't repair a streak (D6).
 */
export function loggedDayOf(
  e: Pick<EntryRow, 'occurredAt' | 'occurredAtCorrected' | 'receivedAt'>,
): LocalDate {
  const skew = Math.abs(e.occurredAtCorrected.getTime() - e.occurredAt.getTime());
  const delay = e.receivedAt.getTime() - e.occurredAtCorrected.getTime();
  const trusted = skew <= SYNC_POLICY.maxTrustedSkewMs && delay <= SYNC_POLICY.maxTrustedDelayMs;
  return istDateOf(trusted ? e.occurredAtCorrected : e.receivedAt);
}

export interface CycleTotals {
  /** Spend in the cycle: the sum of the per-category actuals. */
  spentPaise: number;
  /** Income entries in the cycle, refunds excluded while refunds reduce spend. */
  incomePaise: number;
  investmentPaise: number;
  /** Deposits minus withdrawals in the cycle, by goal kind. */
  goalDepositsPaise: { emergency: number; custom: number };
  /** Spend minus refunds per category, floored at ₹0 (categories.md §6 rule 1, §8.3). */
  byCategory: Record<Category, number>;
  byBucket: Record<Bucket, Paise>;
  expenseCount: number;
}

/** Totals of a cycle's live entries by entry date (categories.md §6, §8). */
export async function cycleTotals(
  db: DbOrTx,
  userId: string,
  cycle: { start: string; end: string },
  remaps: Remaps,
): Promise<CycleTotals> {
  return totalsOf(await liveEntries(db, userId, cycle), remaps);
}

/** `cycleTotals` for several cycles, given oldest first, in one read; `remaps[i]` is cycle i's map. */
export async function totalsByCycle(
  db: DbOrTx,
  userId: string,
  cycles: readonly { start: string; end: string }[],
  remaps: readonly Remaps[],
): Promise<CycleTotals[]> {
  const [first, last] = [cycles[0], cycles.at(-1)];
  if (!first || !last) return [];
  const rows = await liveEntries(db, userId, { start: first.start, end: last.end });
  return cycles.map((c, i) =>
    totalsOf(
      rows.filter((r) => r.on >= c.start && r.on <= c.end),
      remaps[i]!,
    ),
  );
}

function liveEntries(db: DbOrTx, userId: string, span: { start: string; end: string }) {
  return db
    .select({
      on: entries.entryDate,
      type: entries.type,
      amountPaise: entries.amountPaise,
      category: entries.category,
      incomeKind: entries.incomeKind,
      goalKind: goals.kind,
    })
    .from(entries)
    .leftJoin(goals, eq(goals.id, entries.goalId))
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.deleted, false),
        between(entries.entryDate, span.start, span.end),
      ),
    );
}

function totalsOf(rows: Awaited<ReturnType<typeof liveEntries>>, remaps: Remaps): CycleTotals {
  const spend = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  const refunds = { ...spend };
  const out = {
    incomePaise: 0,
    investmentPaise: 0,
    goalDepositsPaise: { emergency: 0, custom: 0 },
    expenseCount: 0,
  };
  for (const r of rows) {
    switch (r.type) {
      case 'expense':
        spend[r.category!] += r.amountPaise;
        out.expenseCount += 1;
        break;
      case 'income':
        if (ENTRY_POLICY.refundsReduceSpend && r.incomeKind === 'refund' && r.category) {
          refunds[r.category] += r.amountPaise;
        } else {
          out.incomePaise += r.amountPaise;
        }
        break;
      case 'investment':
        out.investmentPaise += r.amountPaise;
        break;
      case 'goal_deposit':
        out.goalDepositsPaise[r.goalKind === 'emergency' ? 'emergency' : 'custom'] += r.amountPaise;
        break;
      // salary and card_bill_payment are never spend or income in the cycle maths (§8 rules 5, 7).
    }
  }
  const byCategory = Object.fromEntries(
    CATEGORIES.map((c) => [c, Math.max(0, spend[c] - refunds[c])]),
  ) as Record<Category, number>;
  const byBucket = rollUpByBucket(
    CATEGORIES.map((c) => ({ category: c, amount: byCategory[c] })),
    remaps,
  );
  const spentPaise = CATEGORIES.reduce((s, c) => s + byCategory[c], 0);
  return { ...out, spentPaise, byCategory, byBucket };
}

/**
 * Expense and income entries in the engine's shape for `currentBalance` (engine-spec §11.3): those
 * that can be "since" the balance base, and those whose logged day can fall in a salary-credit
 * look-back after it (5 days before a salary day).
 */
/**
 * A goal deposit (negative for a withdrawal) as a read-only server entry in the pull stream (WS-6
 * brief step 6; categories.md §8). The caller holds the user lock, so `change_seq` stays in order.
 */
export async function insertGoalDepositEntry(
  tx: Tx,
  x: {
    userId: string;
    goalId: string;
    goalDepositId: string;
    amountPaise: number;
    entryDate: LocalDate;
    at: Date;
  },
): Promise<void> {
  await tx.insert(entries).values({
    id: randomUUID(),
    userId: x.userId,
    type: 'goal_deposit',
    amountPaise: x.amountPaise,
    entryDate: x.entryDate,
    source: 'system',
    occurredAt: x.at,
    occurredAtCorrected: x.at,
    receivedAt: x.at,
    updatedAt: x.at,
    goalId: x.goalId,
    goalDepositId: x.goalDepositId,
  });
}

/**
 * A bill marked paid (PRD §6.16; categories.md §8.5): a spend (`expense`) or a `card_bill_payment`
 * record, with source `bill`. Read-only on the phone like other server rows. The caller holds the
 * user lock, so `change_seq` stays in order.
 */
export async function insertBillEntry(
  tx: Tx,
  x: {
    id: string;
    userId: string;
    billId: string;
    type: 'expense' | 'card_bill_payment';
    amountPaise: number;
    category: EntryRow['category'];
    note: string;
    entryDate: LocalDate;
    at: Date;
  },
): Promise<EntryRow> {
  const [row] = await tx
    .insert(entries)
    .values({
      id: x.id,
      userId: x.userId,
      type: x.type,
      amountPaise: x.amountPaise,
      category: x.category,
      note: x.note,
      entryDate: x.entryDate,
      source: 'bill',
      occurredAt: x.at,
      occurredAtCorrected: x.at,
      receivedAt: x.at,
      updatedAt: x.at,
      billId: x.billId,
    })
    .returning();
  return row!;
}

/**
 * The spends a user ticked when applying a statement (PRD §6.15; CL 47 as the owner decided on
 * 2026-12-12): source `statement`, editable on the phone in amount, category and note only. The
 * caller holds the user lock, so `change_seq` stays in order.
 */
export async function insertStatementEntries(
  tx: Tx,
  x: {
    userId: string;
    statementId: string;
    at: Date;
    spends: readonly { date: LocalDate; amountPaise: number; category: Category; note?: string }[];
  },
): Promise<void> {
  if (x.spends.length === 0) return;
  await tx.insert(entries).values(
    x.spends.map((s) => ({
      id: randomUUID(),
      userId: x.userId,
      type: 'expense' as const,
      amountPaise: s.amountPaise,
      category: s.category,
      note: s.note ?? null,
      entryDate: s.date,
      source: 'statement' as const,
      occurredAt: x.at,
      occurredAtCorrected: x.at,
      receivedAt: x.at,
      updatedAt: x.at,
      statementId: x.statementId,
    })),
  );
}

/**
 * "Delete data from this statement" (consents §4.9): tombstones every live entry it created, each
 * with a new `change_seq`, so phones drop them on their next pull. The caller holds the user lock.
 */
export async function deleteStatementEntries(
  tx: Tx,
  userId: string,
  statementId: string,
  at: Date,
): Promise<string[]> {
  const rows = await tx
    .update(entries)
    .set({
      deleted: true,
      deletedAt: at,
      version: sql`${entries.version} + 1`,
      changeSeq: sql`nextval('entry_change_seq')`,
      updatedAt: at,
    })
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.statementId, statementId),
        eq(entries.deleted, false),
      ),
    )
    .returning({ entryDate: entries.entryDate });
  return rows.map((r) => r.entryDate);
}

/**
 * The days a "No spend today" tap was logged from `from` on, for the salary-credit look-back (CL 33;
 * D-24). Cleared marks count too: the tap was still logged that day (CL 70).
 */
export async function noSpendTapDays(
  db: DbOrTx,
  userId: string,
  from: LocalDate,
): Promise<LocalDate[]> {
  const rows = await db
    .select({ day: noSpendDays.day })
    .from(noSpendDays)
    .where(and(eq(noSpendDays.userId, userId), gte(noSpendDays.day, from)));
  return rows.map((r) => r.day as LocalDate);
}

/**
 * Entries received at `at` or later, found by an index: `received_at` has none, so asking for it
 * alone reads all of the member's history. Every write to an entry takes the next `change_seq` and
 * sets `updated_at`, one at a time for each member (lock.ts), and an entry is never received after
 * its last change. So all of them come after the last entry changed before `at`. A day is added for
 * clocks that differ and requests that waited for the lock.
 *
 * `between` and the sort by member keep Postgres on the member's own index for that last one. With
 * `=` and few members it walks everybody's entries backwards, which is long for one who hasn't
 * logged lately.
 */
export function receivedSince(userId: string, at: Date) {
  const older = new Date(at.getTime() - 24 * 60 * 60 * 1000);
  return and(
    gte(entries.receivedAt, at),
    sql`${entries.changeSeq} > coalesce((select e.change_seq from entries e
      where e.user_id between ${userId} and ${userId} and e.updated_at < ${older}
      order by e.user_id desc, e.change_seq desc limit 1), 0)`,
  );
}

export async function balanceEntries(
  db: DbOrTx,
  userId: string,
  base: { on: LocalDate },
): Promise<TrackerEntry[]> {
  const rows = await db
    .select()
    .from(entries)
    .where(
      and(
        eq(entries.userId, userId),
        eq(entries.deleted, false),
        or(eq(entries.type, 'expense'), eq(entries.type, 'income')),
        or(
          gte(entries.entryDate, base.on),
          receivedSince(userId, istMidnight(addDays(base.on, -5))),
        ),
      ),
    );
  return rows.map((r) => ({
    kind: r.type as 'expense' | 'income',
    amount: r.amountPaise as Paise,
    on: r.entryDate as LocalDate,
    loggedOn: loggedDayOf(r),
    loggedAt: r.occurredAtCorrected.getTime(),
  }));
}
