import { schema } from '@paisaroll/db';
import { expect, it } from 'vitest';
import { generateCheckins } from '../../src/modules/checkins';
import { seedHistory } from '../../src/modules/loadtest/history';
import { scheduleCheckinPushes } from '../../src/modules/notifications';
import { useHarness } from '../support/harness';
import { statementsOf } from '../support/query-count';

// The Sunday job visits every member in 30 minutes, and nearly all of its time is waiting for
// queries (docs/qa/load-and-performance.md), so these grow only on purpose.
const h = useHarness();

/** The statements of each transaction, without its begin and commit. */
function transactions(sent: string[]) {
  const all: string[][] = [];
  for (const q of sent) {
    if (/^begin/i.test(q)) all.push([]);
    else if (!/^commit/i.test(q)) all.at(-1)?.push(q);
  }
  return all;
}

it('makes a check-in without asking for the same rows twice', async () => {
  h.clock.set('2026-12-20T12:00:00+05:30');
  await seedHistory(h.deps, { users: 6, seed: 5, salaryDay: 1 });
  h.clock.set('2026-12-27T19:00:00+05:30');
  const sent = await statementsOf(h.pool, async () => {
    expect(await generateCheckins(h.deps)).toEqual({ created: 6, skipped: 0 });
  });
  const each = transactions(sent);
  expect(each).toHaveLength(6);
  for (const queries of each) {
    // Reads that differ only in their dates still count apart.
    expect(queries.length).toBeLessThanOrEqual(28);
  }
});

it('plans everybody’s push together, once', async () => {
  h.clock.set('2026-12-20T12:00:00+05:30');
  await seedHistory(h.deps, { users: 6, seed: 5, salaryDay: 1 });
  h.clock.set('2026-12-27T19:00:00+05:30');
  await generateCheckins(h.deps);
  const sent = await statementsOf(h.pool, async () => {
    expect(await scheduleCheckinPushes(h.deps)).toEqual({ scheduled: 6 });
  });
  expect(sent.filter((q) => /^insert/i.test(q))).toHaveLength(1);
  expect(await scheduleCheckinPushes(h.deps)).toEqual({ scheduled: 0 });
  const rows = await h.db.select().from(schema.notifications);
  expect(rows.filter((r) => r.kind === 'N14')).toHaveLength(6);
});
