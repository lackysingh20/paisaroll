import { Bucket, type BucketYear as BucketYearSchema } from '@paisaroll/contracts';
import type { z } from 'zod';
import type { AppDeps } from '../../core/deps';
import { getRemaps } from '../categories';
import { cycleTotals } from '../entries/store';
import { listCycles } from '../tracker';

type BucketYearBody = z.infer<typeof BucketYearSchema>;

/** P-Bucket's Year view: 12 cycles, as "a year" of salary months (prd-v1.md §8.3). */
const YEAR_CYCLES = 12;

/**
 * GET /insights/year: each bucket's actual spend for the last 12 tracked cycles, oldest first.
 * Totals come from `cycleTotals` with today's map, as GET /insights/summary's buckets do, so the
 * Year bars match the Month view's last-3-months bars. Cycles before tracking started are not
 * listed (product rule 2: unknown is not ₹0).
 */
export async function bucketYear(deps: AppDeps, userId: string): Promise<BucketYearBody> {
  const { cycles } = await listCycles(deps, deps.db, userId);
  const remaps = await getRemaps(deps.db, userId);
  const out: BucketYearBody['cycles'] = [];
  for (const c of cycles.slice(0, YEAR_CYCLES).reverse()) {
    const totals = await cycleTotals(deps.db, userId, c, remaps);
    out.push({
      cycle: { start: c.start, end: c.end },
      soFar: c.status === 'open',
      buckets: Bucket.options.map((bucket) => ({ bucket, actualPaise: totals.byBucket[bucket] })),
    });
  }
  return { cycles: out };
}
