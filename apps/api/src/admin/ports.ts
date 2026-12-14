import { schema } from '@paisaroll/db';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '../core/db';
import { OTP_POLICY } from '../core/policy';

/**
 * INTERIM. Reads and one write that belong to other workstreams' modules, isolated here until
 * they export a function for them (WS-10 status, requests R-2 and R-3). Nothing else in
 * `src/admin` touches these tables.
 */
const { coinLedger, otpLockouts, otpRequests } = schema;

/** R-3 (WS6 coin module): the balance is the sum of the append-only ledger. Read-only. */
export async function coinBalance(db: DbOrTx, userId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${coinLedger.coins}), 0)::int` })
    .from(coinLedger)
    .where(eq(coinLedger.userId, userId));
  return row?.total ?? 0;
}

/** The number's OTP lock, if it is still in force. Read-only. */
export async function otpLockedUntil(db: DbOrTx, phoneHmac: Buffer, now: Date) {
  const [row] = await db
    .select({ lockedUntil: otpLockouts.lockedUntil })
    .from(otpLockouts)
    .where(and(eq(otpLockouts.phoneHmac, phoneHmac), gt(otpLockouts.lockedUntil, now)))
    .limit(1);
  return row?.lockedUntil ?? null;
}

/**
 * R-2 item 4 (WS2 OTP module). Clears the lock and the wrong-code count behind it; otherwise the
 * next wrong code would lock the number again at once (the count is a sliding window over
 * `otp_requests.attempts`). Takes the same advisory lock as the OTP service's `lockNumber`.
 */
export async function clearOtpLockout(tx: Tx, phoneHmac: Buffer, now: Date) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${phoneHmac.toString('hex')}, 0))`,
  );
  const since = new Date(now.getTime() - OTP_POLICY.wrongCodeWindowMs);
  await tx.delete(otpLockouts).where(eq(otpLockouts.phoneHmac, phoneHmac));
  await tx
    .update(otpRequests)
    .set({ attempts: 0 })
    .where(and(eq(otpRequests.phoneHmac, phoneHmac), gt(otpRequests.createdAt, since)));
}
