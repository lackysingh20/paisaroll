import type { Db } from '@paisaroll/db';

export type { Db };
/** A Drizzle transaction handle. Services that must run inside a caller's transaction take this. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type DbOrTx = Db | Tx;

/** Postgres SQLSTATE for a unique-constraint violation. */
export const UNIQUE_VIOLATION = '23505';

export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = (err as { cause?: unknown })?.cause ?? err;
  const pg = e as { code?: string; constraint?: string };
  return pg?.code === UNIQUE_VIOLATION && (!constraint || pg.constraint === constraint);
}

/** Codes that mean the connection went, or couldn't be made: the server stopping, or the network. */
const CONNECTION_CODE =
  /^(08...|57P0[1-3]|ECONNREFUSED|ECONNRESET|EPIPE|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)$/;
/** node-postgres gives these two no code. */
const CONNECTION_MESSAGE =
  /^(Connection terminated unexpectedly|Client has encountered a connection error)/;

/** The database connection was lost (a restart or a failover), so the same request can work soon. */
export function isConnectionLost(err: unknown): boolean {
  const e = ((err as { cause?: unknown })?.cause ?? err) as { code?: unknown; message?: unknown };
  return CONNECTION_CODE.test(String(e?.code)) || CONNECTION_MESSAGE.test(String(e?.message));
}
