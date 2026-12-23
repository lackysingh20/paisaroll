import { getTableConfig } from 'drizzle-orm/pg-core';
import { expect, it } from 'vitest';
import * as schema from '../src/schema';

// The retention purge deletes devices, and each delete cascades to that device's sessions. Without
// an index on the link, Postgres reads the whole sessions table once per device.
it('sessions can be found by device', () => {
  const { indexes } = getTableConfig(schema.sessions);
  const leading = indexes.map((i) => (i.config.columns[0] as { name: string }).name);
  expect(leading).toContain(schema.sessions.deviceId.name);
});
