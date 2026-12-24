import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { expect, it } from 'vitest';
import * as schema from '../src/schema';

// `desc(column)` in a query puts nulls first, but `.desc()` alone in an index puts them last, and
// then Postgres sorts the rows again instead of reading them in the index's order.

/** Their queries in admin/audit.ts ask for `nulls last` themselves. */
const NULLS_LAST = ['audit_log_target_at_idx', 'audit_log_at_idx'];

it('every descending index puts nulls where a query’s desc() does', () => {
  const last: string[] = [];
  for (const table of Object.values(schema).filter((t) => is(t, PgTable)) as PgTable[]) {
    for (const { config } of getTableConfig(table).indexes) {
      const orders = config.columns.map(
        (c) => (c as { indexConfig?: { order?: string; nulls?: string } }).indexConfig,
      );
      if (orders.some((o) => o?.order === 'desc' && o.nulls !== 'first')) last.push(config.name!);
    }
  }
  expect(last).toEqual(NULLS_LAST);
});
