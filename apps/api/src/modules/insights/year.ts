import { Bucket, type BucketYear as BucketYearSchema } from '@paisaroll/contracts';
import type { z } from 'zod';
import type { AppDeps } from '../../core/deps';
import { remapsForCycles } from '../categories';
import { totalsByCycle } from '../entries/store';
import { listCycles } from '../tracker';

type BucketYearBody = z.infer<typeof BucketYearSchema>;

/** P-Bucket's Year view: 12 cycles, as "a year" of salary months (prd-v1.md §8.3). */
const YEAR_CYCLES = 12;

/**
 * GET /insights/year: each bucket's actual spend for the last 12 tracked cycles, oldest first.
 * Each month is bucketed with the map it closed with, today's for the open one (owner B3;
 * categories.md §5 rule 3), as GET /insights/summary?cycle= and GET /cycles/{start}/entries'
 * `bucketCategories` are, so a bar and the entries under it always agree. Cycles before tracking
 * started are not listed (product rule 2: unknown is not ₹0).
 */
export async function bucketYear(deps: AppDeps, userId: string): Promise<BucketYearBody> {
  const { cycles } = await listCycles(deps, deps.db, userId);
  const year = cycles.slice(0, YEAR_CYCLES).reverse();
  const remaps = await remapsForCycles(
    deps.db,
    userId,
    year.map((c) => ({ start: c.start, open: c.status === 'open' })),
  );
  const totals = await totalsByCycle(deps.db, userId, year, remaps);
  return {
    cycles: year.map((c, i) => ({
      cycle: { start: c.start, end: c.end },
      soFar: c.status === 'open',
      buckets: Bucket.options.map((bucket) => ({
        bucket,
        actualPaise: totals[i]!.byBucket[bucket],
      })),
    })),
  };
}
