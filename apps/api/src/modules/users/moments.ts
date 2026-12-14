import { schema } from '@paisaroll/db';
import { asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../core/db';

const { userMoments } = schema;

export type MomentName = (typeof schema.moment.enumValues)[number];

/** One-time moments the account has seen, oldest first (prd-v1.md §14.1 rule 5). */
export async function seenMoments(db: DbOrTx, userId: string): Promise<MomentName[]> {
  const rows = await db
    .select({ moment: userMoments.moment })
    .from(userMoments)
    .where(eq(userMoments.userId, userId))
    .orderBy(asc(userMoments.seenAt), asc(userMoments.moment));
  return rows.map((r) => r.moment);
}

/** Records a moment as seen. Idempotent: a repeat keeps the first time. */
export async function markSeen(db: DbOrTx, userId: string, moment: MomentName, at: Date) {
  await db.insert(userMoments).values({ userId, moment, seenAt: at }).onConflictDoNothing();
}
