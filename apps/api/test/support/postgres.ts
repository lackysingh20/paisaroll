import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { createDb } from '@paisaroll/db';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const migrationsFolder = fileURLToPath(
  new URL('../../../../packages/db/migrations', import.meta.url),
);

/**
 * Starts Postgres 17 once for the integration project and applies the real migrations. Pulled
 * through Google's Docker Hub mirror (ADR 0402): Docker Hub refused GitHub's runners on 2026-12-16.
 */
export default async function setup(project: TestProject) {
  const container = await new PostgreSqlContainer(
    'mirror.gcr.io/library/postgres:17-alpine',
  ).start();
  const url = container.getConnectionUri();
  const { db, pool } = createDb({ connectionString: url });
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await pool.end();
  }
  project.provide('databaseUrl', url);
  return async () => {
    await container.stop();
  };
}
