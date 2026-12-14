import { sql } from 'drizzle-orm';
import type { Tx } from '../../core/db';

/**
 * One transaction-scoped advisory lock per user for every WS6 write (offline-sync.md §6 step 2).
 * Entries, coins, streaks and goals all take the same lock, so there is one lock order and no
 * deadlock; it is re-entrant within a transaction. Holding it while taking `nextval` keeps
 * `change_seq` order equal to commit order for the user.
 */
export async function lockUser(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 6))`);
}

/**
 * The shared form of the same lock, for readers that must not see a user's write half-done: a pull
 * waits for an in-flight push, so it never moves its cursor past a change still to commit.
 */
export async function lockUserShared(tx: Tx, userId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock_shared(hashtextextended(${userId}, 6))`);
}
