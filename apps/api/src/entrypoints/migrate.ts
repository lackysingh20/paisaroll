// Cloud Run job "migrate": applies pending SQL migrations, then exits. Runs before each deploy.
import { createDb } from '@paisaroll/db';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { readDbConfig } from '../core/env';

// The build copies packages/db/migrations next to the bundle (dist/migrations).
const migrationsFolder = fileURLToPath(new URL('./migrations', import.meta.url));

const { db, pool } = createDb(readDbConfig());
try {
  await migrate(db, { migrationsFolder });
  console.warn(JSON.stringify({ severity: 'INFO', message: 'migrations applied' }));
} finally {
  await pool.end();
}
