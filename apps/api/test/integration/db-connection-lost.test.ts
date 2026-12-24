import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { createDb, schema, type Db } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { getContainerRuntimeClient } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { TEST_ENV } from '../support/config';
import { useHarness } from '../support/harness';

const h = useHarness();
const PHONE = '+919876543210';

/** Ends connections as a restart does. `pids` leaves out the one that asks. */
const terminate = (pids: number[]) =>
  h.pool.query('select pg_terminate_backend(pid) from unnest($1::int[]) as pid', [pids]);

/** The connection a query ran on. It waits a moment, so three at once need three connections. */
const pidOf = async (db: Pick<Db, 'execute'>) => {
  const { rows } = await db.execute<{ pid: number }>(
    sql`select pg_backend_pid() as pid from pg_sleep(0.2)`,
  );
  return rows[0]!.pid;
};

describe('the pool, when Postgres closes a connection', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { db, pool } = createDb({ connectionString: inject('databaseUrl'), max: 3 });
  afterAll(async () => {
    logged.mockRestore();
    await pool.end();
  });

  it('replaces the idle ones, and logs each with its code only', async () => {
    const pids = await Promise.all([pidOf(db), pidOf(db), pidOf(db)]);
    expect(new Set(pids).size).toBe(3);
    expect(pool.idleCount).toBe(3);

    await terminate(pids);
    await vi.waitFor(() => expect(pool.totalCount).toBe(0));

    expect(pids).not.toContain(await pidOf(db));
    expect(logged.mock.calls.map(([line]) => JSON.parse(line as string))).toEqual(
      pids.map(() => ({
        severity: 'WARNING',
        message: 'database connection lost',
        code: '57P01',
      })),
    );
  });

  it('fails a transaction whose connection goes between two queries, and carries on', async () => {
    const lost = db.transaction(async (tx) => {
      await terminate([await pidOf(tx)]);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await tx.execute(sql`select 1`);
    });
    await expect(lost).rejects.toThrow();
    expect((await db.execute(sql`select 1 as one`)).rows).toEqual([{ one: 1 }]);
    expect(pool.waitingCount).toBe(0);
  });
});

describe('a request in flight when its connection goes', () => {
  it('gets a 503 the phone retries, and the retry is applied once', async () => {
    const me = await h.signIn(PHONE);
    const token = me.tokens.accessToken;
    await h.pool.query(`
      create or replace function test_slow() returns trigger language plpgsql as
        $$ begin perform pg_sleep(3); return new; end $$;
      create trigger test_slow before update on users for each row execute function test_slow();`);
    const change = () => h.call('PATCH', '/me', { token, body: { name: 'Asha' } });
    try {
      const waiting = change();
      const pid = await vi.waitFor(async () => {
        const { rows } = await h.pool.query<{ pid: number }>(
          `select pid from pg_stat_activity where wait_event = 'PgSleep'`,
        );
        expect(rows).toHaveLength(1);
        return rows[0]!.pid;
      });
      await terminate([pid]);
      const res = await waiting;
      expect(res.status).toBe(503);
      expect(res.body.error).toMatchObject({ code: 'internal_error' });
      // Without Retry-After each phone spreads its own retries out (offline-sync.md §11).
      expect(res.headers.get('retry-after')).toBeNull();
    } finally {
      await h.pool.query('drop trigger test_slow on users');
    }
    expect((await change()).status).toBe(200);
    const [user] = await h.db.select().from(schema.users);
    expect(user!.name).toBe('Asha');
  });
});

describe('the api process, when Postgres stops and starts again', () => {
  let postgres: StartedPostgreSqlContainer;
  let server: ChildProcess;
  let base: string;
  let output = '';

  const freePort = () =>
    new Promise<number>((resolve) => {
      const probe = createServer().listen(0, () => {
        const { port } = probe.address() as AddressInfo;
        probe.close(() => resolve(port));
      });
    });
  /** A route that writes to the database: a code for a number that hasn't asked before. */
  let numbers = 9_800_000_000;
  const send = () =>
    fetch(`${base}/auth/otp/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: `+91${numbers++}`, deviceId: randomUUID() }),
    });

  beforeAll(async () => {
    // A fixed port on our side: Docker would choose another when the container starts again.
    const [dbPort, port] = [await freePort(), await freePort()];
    postgres = await new PostgreSqlContainer('mirror.gcr.io/library/postgres:17-alpine')
      .withExposedPorts({ container: 5432, host: dbPort })
      .start();
    const env = {
      ...process.env,
      ...TEST_ENV,
      PORT: String(port),
      LOG_LEVEL: 'fatal',
      DB_HOST: postgres.getHost(),
      DB_PORT: String(dbPort),
      DB_NAME: postgres.getDatabase(),
      DB_USER: postgres.getUsername(),
      DB_PASSWORD: postgres.getPassword(),
      DB_SSL: 'disable',
    };
    const { db, pool } = createDb({ connectionString: postgres.getConnectionUri() });
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL('../../../../packages/db/migrations', import.meta.url),
      ),
    });
    await pool.end();
    base = `http://127.0.0.1:${port}`;
    const entry = fileURLToPath(new URL('../../src/entrypoints/server.ts', import.meta.url));
    server = spawn(process.execPath, ['--import', 'tsx', entry], {
      env,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    server.stderr!.on('data', (chunk) => (output += chunk));
    await vi.waitFor(async () => expect((await fetch(`${base}/health`)).status).toBe(200), 30_000);
  });
  afterAll(async () => {
    server?.kill('SIGKILL');
    await postgres?.stop();
  });

  it('stays up, answers 503 while it is gone, and works again by itself', async () => {
    expect((await send()).status).toBe(202);

    const { container } = await getContainerRuntimeClient();
    const database = container.getById(postgres.getId());
    await database.stop();
    expect((await send()).status).toBe(503);

    await database.start();
    await vi.waitFor(async () => expect((await send()).status).toBe(202), 20_000);
    expect(server.exitCode).toBeNull();
    expect(output).toContain('"message":"database connection lost"');
  });
});
