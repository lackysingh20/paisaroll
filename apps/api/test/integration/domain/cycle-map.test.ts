/**
 * Owner B3 (conflict-log 107; orchestrator ruling (a), 2026-12-24): a past month is read with the
 * category map it closed with (categories.md §5 rule 3; PRD §6.12), so P-Bucket's bars and its
 * See entries agree. GET /cycles/{start}/entries says which categories were in each bucket that
 * month; the past-cycle summary and the Year view bucket by the same map. The open cycle, and a
 * cycle with no summary row, use today's map.
 */
import { getBucketYear, getInsightsSummary, listCycleEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, type User } from './helpers';

const h = useHarness();

async function goTo(date: string, u: User) {
  h.clock.set(`${date}T04:30:00.000Z`);
  await u.renew();
}

/** December closed with the default map; then the user moves Eating out to Daily needs. */
async function remappedAfterClose() {
  const u = await newUser(h);
  await setUpTracker(u, { salaryPaise: rs(50_000) });
  await insertEntry(h, u.id, {
    amountPaise: rs(900),
    entryDate: '2026-12-06',
    category: 'eating_out',
  });
  await goTo('2027-01-05', u);
  await h.db.insert(schema.monthlySummaries).values({
    userId: u.id,
    cycleStart: '2026-12-01',
    cycleEnd: '2026-12-31',
    spentPaise: rs(900),
    incomePaise: 0,
    savedPaise: 0,
    actuals: {},
    categoryMap: {},
    daysLogged: 1,
    noSpendDays: 0,
    lateEntriesUntil: '2027-01-07',
  });
  const moved = await u.as('PUT', '/categories/map', {
    remaps: [{ category: 'eating_out', bucket: 'daily_needs' }],
  });
  expect(moved.status).toBe(200);
  await insertEntry(h, u.id, {
    amountPaise: rs(400),
    entryDate: '2027-01-03',
    category: 'eating_out',
  });
  return u;
}

describe('B3: a past month keeps the category map it closed with', () => {
  it('GET /cycles/{start}/entries says which categories were in each bucket that month', async () => {
    const u = await remappedAfterClose();
    const dec = await u.as('GET', '/cycles/2026-12-01/entries');
    expectContract(dec, listCycleEntries, 200);
    expect(dec.body.bucketCategories.lifestyle).toContain('eating_out');
    expect(dec.body.bucketCategories.daily_needs).not.toContain('eating_out');

    const jan = await u.as('GET', '/cycles/2027-01-01/entries');
    expectContract(jan, listCycleEntries, 200);
    expect(jan.body.bucketCategories.daily_needs).toContain('eating_out');
    expect(jan.body.bucketCategories.lifestyle).not.toContain('eating_out');
    // Every category is in exactly one bucket.
    const all = Object.values(dec.body.bucketCategories as Record<string, string[]>).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(11);
  });

  it("the past month's summary buckets its spends by that month's map", async () => {
    const u = await remappedAfterClose();
    const res = await u.as('GET', '/insights/summary?cycle=2026-12-01');
    expectContract(res, getInsightsSummary, 200);
    const actual = Object.fromEntries(
      res.body.buckets.map((b: { bucket: string; actualPaise: number }) => [
        b.bucket,
        b.actualPaise,
      ]),
    );
    expect(actual).toMatchObject({ lifestyle: rs(900), daily_needs: 0 });
  });

  it('the Year view buckets each month by its own map', async () => {
    const u = await remappedAfterClose();
    const res = await u.as('GET', '/insights/year');
    expectContract(res, getBucketYear, 200);
    const byCycle = Object.fromEntries(
      res.body.cycles.map(
        (c: { cycle: { start: string }; buckets: { bucket: string; actualPaise: number }[] }) => [
          c.cycle.start,
          Object.fromEntries(c.buckets.map((b) => [b.bucket, b.actualPaise])),
        ],
      ),
    );
    expect(byCycle['2026-12-01']).toMatchObject({ lifestyle: rs(900), daily_needs: 0 });
    expect(byCycle['2027-01-01']).toMatchObject({ lifestyle: 0, daily_needs: rs(400) });
  });
});
