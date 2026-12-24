import { schema } from '@paisaroll/db';
import type { LocalDate } from '@paisaroll/engine';
import { asc, count, desc, eq, sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import type { Tx } from '../../src/core/db';
import { balanceEntries } from '../../src/modules/entries/store';
import { seedHistory } from '../../src/modules/loadtest/history';
import { loggedOn } from '../../src/modules/streaks';
import { useHarness } from '../support/harness';

// "Logged since Thursday" is asked on every read of the streak and by the Sunday job. It must not
// read a member's whole history to answer (docs/qa/load-and-performance.md).
const h = useHarness();
const { entries } = schema;

/** Rows of `entries` that the work fetched. */
async function fetched(work: (tx: Tx) => Promise<unknown>) {
  return h.db.transaction(async (tx) => {
    const soFar = async () => {
      const { rows } = await tx.execute<{ n: string }>(
        sql`select seq_tup_read + idx_tup_fetch as n from pg_stat_xact_user_tables where relname = 'entries'`,
      );
      return Number(rows[0]!.n);
    };
    const before = await soFar();
    await work(tx);
    return (await soFar()) - before;
  });
}

async function busiestOf(members: number) {
  h.clock.set('2026-12-20T12:00:00+05:30');
  await seedHistory(h.deps, { users: members, seed: 5, salaryDay: 1 });
  await h.db.execute(sql`analyze entries`);
  const [busiest] = await h.db
    .select({ id: entries.userId, all: count() })
    .from(entries)
    .groupBy(entries.userId)
    .orderBy(desc(count()))
    .limit(1);
  return busiest!;
}

it('the streak and the balance read the last days’ entries, not the whole history', async () => {
  // Enough members that Postgres chooses the indexes it would for 100,000.
  const { id, all } = await busiestOf(200);
  const streak = await fetched((tx) => loggedOn(tx, id, '2026-12-20' as LocalDate));
  const balance = await fetched((tx) => balanceEntries(tx, id, { on: '2026-12-18' as LocalDate }));
  expect({ streak: streak < all / 4, balance: balance < all / 4 }).toEqual({
    streak: true,
    balance: true,
  });
}, 60_000);

it('an entry still counts when an older one was changed after it', async () => {
  const { id } = await busiestOf(2);
  h.clock.set('2026-12-24T12:00:00+05:30');
  const now = h.clock.now();
  const [old] = await h.db
    .select()
    .from(entries)
    .where(eq(entries.userId, id))
    .orderBy(asc(entries.changeSeq))
    .limit(1);
  const { changeSeq, ...copy } = old!;
  await h.db.insert(entries).values({
    ...copy,
    id: '019b0000-0000-7000-8000-000000000001',
    type: 'expense',
    category: 'food',
    incomeKind: null,
    source: 'manual',
    goalId: null,
    goalDepositId: null,
    billId: null,
    entryDate: '2026-10-05',
    occurredAt: now,
    occurredAtCorrected: now,
    receivedAt: now,
    updatedAt: now,
  });
  await h.db
    .update(entries)
    .set({ changeSeq: sql`nextval('entry_change_seq')`, updatedAt: now })
    .where(eq(entries.id, old!.id));
  const [moved] = await h.db.select().from(entries).where(eq(entries.id, old!.id));
  expect(moved!.changeSeq).toBeGreaterThan(changeSeq);
  expect(await loggedOn(h.db, id, '2026-12-24' as LocalDate)).toBe(true);
  expect(await loggedOn(h.db, id, '2026-12-23' as LocalDate)).toBe(false);
});
