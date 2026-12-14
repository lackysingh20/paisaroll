import { schema } from '@paisaroll/db';
import { and, eq, gt } from 'drizzle-orm';
import type { DbOrTx } from '../core/db';

/**
 * INTERIM. A read that belongs to WS2's OTP module, isolated here until it exports one (WS-10
 * status, request R-2). Nothing else in `src/admin` touches this table.
 */
const { otpLockouts } = schema;

/** The number's OTP lock, if it is still in force. Read-only. */
export async function otpLockedUntil(db: DbOrTx, phoneHmac: Buffer, now: Date) {
  const [row] = await db
    .select({ lockedUntil: otpLockouts.lockedUntil })
    .from(otpLockouts)
    .where(and(eq(otpLockouts.phoneHmac, phoneHmac), gt(otpLockouts.lockedUntil, now)))
    .limit(1);
  return row?.lockedUntil ?? null;
}
