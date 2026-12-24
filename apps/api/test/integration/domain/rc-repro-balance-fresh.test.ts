import { getTrackerSummary } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { newUser, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * Release-candidate finding R4. Owner of the code: lane H (WS6 api, `outdatedDuring` in
 * `tracker/service.ts`, which looks at each day as it ended). It fails until a balance that was
 * outdated in the morning and updated the same day counts as having been outdated.
 */
const h = useHarness();

describe('R4: "balance never outdated in the cycle" (PRD §9.4; journeys J8 step 5)', () => {
  it('no coins for a cycle in which the member was shown "Outdated" and then updated it', async () => {
    const at = (date: string, time: string) => h.clock.set(`${date}T${time}:00.000+05:30`);
    at('2027-01-01', '10:00');
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u, { balancePaise: rs(40_000) });
    const summary = async () => {
      const res = await u.as('GET', '/tracker/summary');
      expectContract(res, getTrackerSummary, 200);
      return res.body;
    };

    at('2027-01-09', '10:00'); // 8 days old, nothing logged
    await u.renew();
    expect((await summary()).outdated).toBe('stale');
    // Updated the same day, and every 7 days after that, so it is never outdated again.
    for (const day of ['09', '16', '23', '30']) {
      at(`2027-01-${day}`, '11:00');
      await u.renew();
      const saved = await u.as('PUT', '/tracker/balance', { amountPaise: rs(30_000) });
      expect(saved.status).toBe(200);
      expect((await summary()).outdated).toBeNull();
    }

    at('2027-02-01', '00:10');
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
    const { coinLedger } = schema;
    const paid = await h.db
      .select({ coins: coinLedger.coins, ref: coinLedger.ref })
      .from(coinLedger)
      .where(and(eq(coinLedger.userId, u.id), eq(coinLedger.reason, 'balance_fresh')));
    expect(paid).toEqual([]);
  });
});
