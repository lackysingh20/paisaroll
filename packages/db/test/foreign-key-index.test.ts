import { getTableConfig, PgDialect, PgTable, type PgColumn } from 'drizzle-orm/pg-core';
import { is, SQL } from 'drizzle-orm';
import { expect, it } from 'vitest';
import * as schema from '../src/schema';

// Deleting a row makes Postgres look for rows that point at it, in every table with a foreign key
// to it. Without an index each deleted row reads those tables whole: at 100,000 members, erasing
// one account took over 10 minutes (docs/qa/query-plans.md).

/** Links nothing is ever deleted through, and nothing hot is searched by. */
const NOT_NEEDED: Record<string, string> = {
  'users.referred_by': 'users rows are pseudonymised, never deleted (retention.md §7.3)',
  'assessments.benchmark_version': 'benchmark versions are never deleted',
};

const text = (where: SQL) => new PgDialect({ casing: 'snake_case' }).sqlToQuery(where).sql;
const snake = (c: PgColumn) => c.name.replace(/[A-Z]/g, (x) => `_${x.toLowerCase()}`);

/** Columns that lead a key or an index that holds every row with a value in it. */
function searchable(table: PgTable): string[] {
  const t = getTableConfig(table);
  return [
    ...t.columns.filter((c) => c.primary).map(snake),
    ...t.primaryKeys.map((k) => snake(k.columns[0]!)),
    ...t.indexes.flatMap(({ config: { columns, where } }) => {
      if (is(columns[0], SQL)) return []; // on an expression, not a column
      const first = snake(columns[0] as PgColumn);
      return !where || text(where).endsWith(`"${first}" is not null`) ? [first] : [];
    }),
  ];
}

it('every foreign key can be searched by an index', () => {
  const missing: string[] = [];
  for (const table of Object.values(schema).filter((t) => is(t, PgTable)) as PgTable[]) {
    const { name, foreignKeys } = getTableConfig(table);
    const found = searchable(table);
    for (const key of foreignKeys) {
      const column = snake(key.reference().columns[0]! as PgColumn);
      if (!found.includes(column) && !(`${name}.${column}` in NOT_NEEDED)) {
        missing.push(`${name}.${column}`);
      }
    }
  }
  expect(missing).toEqual([]);
});
