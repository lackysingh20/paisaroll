import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { seedHistory } from '../../src/modules/loadtest/history';
import { useHarness } from '../support/harness';

const h = useHarness();

it('the history seed makes as many closed cycles as it is asked for', async () => {
  await seedHistory(h.deps, { users: 3, seed: 7, cycles: 12 });
  const rows = await h.db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.monthlySummaries)
    .groupBy(schema.monthlySummaries.userId);
  expect(rows.map((r) => r.n)).toEqual([12, 12, 12]);
});
