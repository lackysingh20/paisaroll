import { schema, type Db } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { addMs, DAY_MS, istDayStart, windowStart, type Clock } from './clock';
import { errors } from './errors';
import { RETENTION_POLICY } from './policy';

const { rateLimits } = schema;

export type LimitRule = { limit: number; windowMs: number } | { limit: number; window: 'ist-day' };

/**
 * Fixed-window counters in `rate_limits` (no cache at launch, ADR 0007). Counts the attempt,
 * then refuses with 429 once the count passes the limit. Keys must already be pseudonymous.
 */
export async function enforceLimit(db: Db, clock: Clock, key: string, rule: LimitRule) {
  if ('windowMs' in rule && rule.windowMs > RETENTION_POLICY.longestRateWindowMs) {
    // The retention purge deletes rows by window start and assumes this bound.
    throw new Error('A rate-limit window longer than RETENTION_POLICY.longestRateWindowMs');
  }
  const now = clock.now();
  const start = 'windowMs' in rule ? windowStart(now, rule.windowMs) : istDayStart(now);
  const end = 'windowMs' in rule ? addMs(start, rule.windowMs) : addMs(start, DAY_MS);
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart: start, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  if ((row?.count ?? 0) > rule.limit) {
    throw errors.rateLimited((end.getTime() - now.getTime()) / 1000);
  }
}
