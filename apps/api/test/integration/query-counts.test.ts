import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { purgeExpired } from '../../src/modules/privacy/purge';
import { useHarness } from '../support/harness';
import { statementsOf } from '../support/query-count';
import {
  ev,
  expense,
  insertEntry,
  newUser,
  push,
  rs,
  setUpTracker,
  takeQuiz,
} from './domain/helpers';

// How many queries a request costs (docs/qa/load-and-performance.md): under load the api's CPU goes
// on queries sent, so these grow only on purpose.
const h = useHarness();

/** A user set up on a salary day `cycles` cycles ago, with one spend in each. */
async function userOf(cycles: number) {
  h.clock.set('2026-01-01T04:30:00.000Z');
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  for (let m = 1; m <= cycles; m++) {
    await insertEntry(h, u.id, {
      amountPaise: rs(100 * m),
      entryDate: `2026-${String(m).padStart(2, '0')}-05`,
    });
  }
  h.clock.set(`2026-${String(cycles).padStart(2, '0')}-20T04:30:00.000Z`);
  await u.renew();
  return u;
}

describe('queries per request', () => {
  it('the year view reads all its cycles at once', async () => {
    const short = await userOf(2);
    await short.as('GET', '/insights/year');
    const two = await statementsOf(h.pool, () => short.as('GET', '/insights/year'));
    const long = await userOf(11);
    let body: { cycles: { cycle: { start: string }; buckets: { actualPaise: number }[] }[] };
    const eleven = await statementsOf(h.pool, async () => {
      body = (await long.as('GET', '/insights/year')).body;
    });
    expect(eleven.length).toBe(two.length);
    // Each cycle still has its own spend.
    expect(body!.cycles.map((c) => c.buckets.reduce((s, b) => s + b.actualPaise, 0))).toEqual(
      Array.from({ length: 11 }, (_, i) => rs(100 * (i + 1))),
    );
  });

  it('the cycle’s insights read the earlier cycles at once', async () => {
    const short = await userOf(1);
    await short.as('GET', '/insights/report-card');
    const first = await statementsOf(h.pool, () => short.as('GET', '/insights/report-card'));
    const long = await userOf(6);
    await long.as('GET', '/insights/report-card');
    const later = await statementsOf(h.pool, () => long.as('GET', '/insights/report-card'));
    expect(later.length).toBeLessThanOrEqual(first.length);
  });

  it('reading coins or the streak writes nothing once the days are closed', async () => {
    const u = await userOf(1);
    await push(h, u, [ev.create(h, expense(h, rs(50)))]);
    h.clock.advance(2 * 86_400_000);
    await u.renew();
    const days = () =>
      h.db
        .select()
        .from(schema.streakDays)
        .where(eq(schema.streakDays.userId, u.id))
        .orderBy(schema.streakDays.day);
    await u.as('GET', '/coins'); // closes the days since
    const closed = await days();
    expect(closed.length).toBeGreaterThan(0);
    h.clock.advance(60_000);
    for (const path of ['/coins', '/streak']) {
      const sent = await statementsOf(h.pool, () => u.as('GET', path));
      expect(sent.filter((q) => /^(insert|update|delete)/i.test(q))).toEqual([]);
    }
    expect(await days()).toEqual(closed);
  });

  it('a saved entry closes the streak once', async () => {
    const u = await userOf(1);
    await push(h, u, [ev.create(h, expense(h, rs(50)))]);
    const sent = await statementsOf(h.pool, () => push(h, u, [ev.create(h, expense(h, rs(60)))]));
    expect(sent.filter((q) => /from "streak_freezes".*order by/i.test(q))).toHaveLength(1);
    expect(sent.length).toBeLessThanOrEqual(36);
  });

  it('the purge counts what it deletes without reading it back', async () => {
    const past = new Date(h.clock.now().getTime() - 10 * 86_400_000);
    await h.db
      .insert(schema.rateLimits)
      .values(
        Array.from({ length: 500 }, (_, i) => ({ key: `old:${i}`, windowStart: past, count: 1 })),
      );
    let purged = 0;
    const sent = await statementsOf(h.pool, async () => {
      purged = (await purgeExpired(h.deps)).rateLimits;
    });
    expect(purged).toBe(500);
    // A backlog of millions of keys would not fit in the job's 512 MB.
    expect(sent.filter((q) => /returning/i.test(q))).toEqual([]);
  });
});
