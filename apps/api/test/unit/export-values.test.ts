import { schema } from '@paisaroll/db';
import { getTableColumns, getTableName, is, type Column } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import type { PhoneCipher } from '../../src/core/crypto';
import type { DbOrTx } from '../../src/core/db';
import { buildExportDocument, EXPORTED_TABLES } from '../../src/modules/privacy/export-document';

/**
 * What the export reads reaches the member (dpdp.md D17; retention.md §8). export-complete.test.ts
 * proves every column is read or has a reason not to be; here the file is built once, then again
 * with one value changed at a time. A change that leaves the file the same was read and lost.
 */
const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';

/** Read to choose or join rows, not to be shown. */
const LINKS: Record<string, readonly string[]> = {
  goal_deposits: ['goalId'],
  goal_milestones: ['goalId'],
  bill_occurrences: ['billId'],
  referrals: ['referrerId', 'friendId'],
};

/** Two different values any column can hold. */
function value(column: Column, second: boolean): unknown {
  if (column.enumValues?.length) return column.enumValues[second ? 1 : 0] ?? column.enumValues[0];
  if (column.getSQLType() === 'uuid') return second ? OTHER : ME;
  switch (column.dataType) {
    case 'date':
      return new Date(second ? 86_400_000 : 0);
    case 'number':
      return second ? 2 : 1;
    case 'boolean':
      return second;
    case 'json':
      return { value: second ? 'second' : 'first' };
    case 'custom':
      return Buffer.from(second ? 'second' : 'first');
    default:
      return second ? 'second' : 'first';
  }
}

async function file(changed?: { table: string; key: string }) {
  const reads: { table: string; key: string }[] = [];
  const from = (table: PgTable) => {
    const name = getTableName(table);
    const columns = getTableColumns(table);
    const row = new Proxy<Record<string, unknown>>(
      {},
      {
        get(_, key) {
          const column = columns[key as string];
          if (!column) return undefined;
          reads.push({ table: name, key: key as string });
          return value(column, changed?.table === name && changed.key === key);
        },
      },
    );
    const rows = Promise.resolve([row]);
    const query = {
      where: () => query,
      orderBy: () => query,
      limit: () => query,
      then: rows.then.bind(rows),
    };
    return query;
  };
  const db = { select: () => ({ from }) } as unknown as DbOrTx;
  const phoneCipher = {
    decrypt: (b: Buffer) => (b.toString() === 'first' ? '+919876543210' : '+919876543299'),
  } as unknown as PhoneCipher;
  const document = await buildExportDocument(db, { phoneCipher }, ME, new Date(0));
  return { text: JSON.stringify(document), reads };
}

describe('every value the export reads is in the file', () => {
  const tables = Object.values(schema).filter((t) => is(t, PgTable)) as PgTable[];

  it.each(EXPORTED_TABLES)('%s', async (name) => {
    const plain = await file();
    const keys = [...new Set(plain.reads.filter((r) => r.table === name).map((r) => r.key))];
    expect(tables.map((t) => getTableName(t))).toContain(name);
    expect(keys.length).toBeGreaterThan(0);
    const lost: string[] = [];
    for (const key of keys.filter((k) => !LINKS[name]?.includes(k))) {
      if ((await file({ table: name, key })).text === plain.text) lost.push(key);
    }
    expect(lost).toEqual([]);
  });
});
