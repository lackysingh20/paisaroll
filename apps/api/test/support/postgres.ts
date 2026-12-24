import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { createDb } from '@paisaroll/db';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestProject } from 'vitest/node';
import { checkEveryRouteSeen } from './no-score';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    /** A file of the routes that answered 2xx in this run (./no-score.ts). */
    routeLog: string;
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
  const routeLog = join(mkdtempSync(join(tmpdir(), 'paisaroll-routes-')), 'seen.txt');
  writeFileSync(routeLog, '');
  project.provide('routeLog', routeLog);
  return async () => {
    await container.stop();
    try {
      await checkEveryRouteSeen(project, routeLog);
    } finally {
      rmSync(dirname(routeLog), { recursive: true });
    }
  };
}
