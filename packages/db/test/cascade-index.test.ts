import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { expect, it } from 'vitest';
import * as schema from '../src/schema';

const leadingColumns = (table: PgTable) =>
  getTableConfig(table).indexes.map((i) => (i.config.columns[0] as { name: string }).name);

// The retention purge deletes devices, and each delete cascades to that device's sessions. Without
// an index on the link, Postgres reads the whole sessions table once per device.
it('sessions can be found by device', () => {
  expect(leadingColumns(schema.sessions)).toContain(schema.sessions.deviceId.name);
});

// The purge also deletes a deleted account's consents after 3 years, and Postgres checks each one
// against statements first (on delete restrict), which reads the whole table without an index.
it('statements can be found by consent', () => {
  expect(leadingColumns(schema.statements)).toContain(schema.statements.consentId.name);
});
