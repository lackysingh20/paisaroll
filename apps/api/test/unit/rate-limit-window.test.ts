import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/core/clock';
import { RETENTION_POLICY } from '../../src/core/policy';
import { enforceLimit } from '../../src/core/rate-limit';
import { FakeClock } from '../support/config';

// The purge deletes rate_limits rows by window start, assuming no window is longer than
// RETENTION_POLICY.longestRateWindowMs (retention.md §3.1). A longer window must be refused.
describe('rate-limit windows', () => {
  it('refuses a window longer than the purge assumes, before touching the database', async () => {
    const db = new Proxy(
      {},
      {
        get: () => {
          throw new Error('database used');
        },
      },
    );
    await expect(
      enforceLimit(db as never, new FakeClock(), 'k', {
        limit: 1,
        windowMs: RETENTION_POLICY.longestRateWindowMs + 1,
      }),
    ).rejects.toThrow(/longer than/);
  });

  it('the IST-day window fits', () => {
    expect(RETENTION_POLICY.longestRateWindowMs).toBeGreaterThanOrEqual(DAY_MS);
  });
});
