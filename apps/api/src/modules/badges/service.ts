import { BadgeKey, type listBadges as listBadgesRoute } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx, Tx } from '../../core/db';
import type { AppDeps } from '../../core/deps';

const { userBadges } = schema;
export type Badge = z.infer<typeof BadgeKey>;
type BadgesBody = z.infer<
  (typeof listBadgesRoute)['responses'][200]['content']['application/json']['schema']
>;

/** Records a badge the first time it is earned; a badge is never taken away (PRD §9.7). */
export async function grantBadge(
  tx: Tx,
  deps: Pick<AppDeps, 'clock'>,
  userId: string,
  badge: Badge,
  ref: string | null = null,
): Promise<void> {
  await tx
    .insert(userBadges)
    .values({ userId, badge, ref, earnedAt: deps.clock.now() })
    .onConflictDoNothing();
}

/** All six badges in the contract's order, earned or not (PRD §9.7). */
export async function listBadges(db: DbOrTx, userId: string): Promise<BadgesBody> {
  const rows = await db.select().from(userBadges).where(eq(userBadges.userId, userId));
  const earned = new Map(rows.map((r) => [r.badge, r.earnedAt]));
  return {
    badges: BadgeKey.options.map((badge) => ({
      badge,
      earnedAt: earned.get(badge)?.toISOString() ?? null,
    })),
  };
}
