import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export { schema };

/** The code only: Postgres' own messages can carry values. The shape is Cloud Logging's. */
function logLostConnection(err: Error & { code?: string }) {
  const line = { severity: 'WARNING', message: 'database connection lost', code: err.code };
  console.error(JSON.stringify(line));
}

/**
 * Creates the Drizzle client over a node-postgres pool. The caller owns the pool's lifetime.
 * Keep `max` × Cloud Run max instances within the database's connection budget (master plan §6).
 */
export function createDb(config: pg.PoolConfig) {
  const pool = new pg.Pool(config);
  // A restart or a failover closes connections, and Node ends a process whose 'error' event nobody
  // listens to. The pool replaces a lost connection by itself; a query that was using it rejects.
  pool.on('connect', (client) => {
    client.once('error', logLostConnection);
    client.on('error', () => {}); // the same loss, reported again as the socket closes
  });
  pool.on('error', () => {}); // an idle client's error, already logged above
  const db = drizzle({ client: pool, schema, casing: 'snake_case' });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>['db'];
