import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export { schema };

/**
 * Creates the Drizzle client over a node-postgres pool. The caller owns the pool's lifetime.
 * Keep `max` × Cloud Run max instances within the database's connection budget (master plan §6).
 */
export function createDb(config: pg.PoolConfig) {
  const pool = new pg.Pool(config);
  const db = drizzle({ client: pool, schema, casing: 'snake_case' });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>['db'];
