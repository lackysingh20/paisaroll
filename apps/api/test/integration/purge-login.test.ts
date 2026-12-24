/**
 * security.md §8.1, A6 and migration 0009: only the privacy job's database login can delete consents
 * and audit rows. Runs in its own Postgres, set up the way Cloud SQL is: the app and the privacy job
 * each have a login and neither is a superuser, which the other tests' connection is.
 */
import { createDb, schema } from '@paisaroll/db';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { purgeExpired, purgeKeptRecords, purgeLeftStaff } from '../../src/modules/privacy/purge';
import { FakeClock } from '../support/config';

const migrationsFolder = fileURLToPath(
  new URL('../../../../packages/db/migrations', import.meta.url),
);
const { auditLog, consents, users } = schema;

let container: StartedPostgreSqlContainer;
let root: ReturnType<typeof createDb>;
const open: ReturnType<typeof createDb>[] = [];

function connect(database: string, user: string) {
  const connection = createDb({
    host: container.getHost(),
    port: container.getPort(),
    database,
    user,
    password: 'test',
    max: 2,
  });
  open.push(connection);
  return connection.db;
}

/** Postgres's own message, under Drizzle's "Failed query" wrapper. */
async function pgError(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (err) {
    return ((err as { cause?: Error }).cause ?? (err as Error)).message;
  }
  throw new Error('expected the statement to be refused');
}

beforeAll(async () => {
  container = await new PostgreSqlContainer('mirror.gcr.io/library/postgres:17-alpine').start();
  root = createDb({ connectionString: container.getConnectionUri() });
  open.push(root);
  // What Terraform makes: Cloud SQL's own users may create roles and are not superusers.
  await root.pool.query(`create role paisaroll_app login password 'test' createrole createdb`);
});
afterAll(async () => {
  await Promise.all(open.map(({ pool }) => pool.end()));
  await container.stop();
});

describe('before Terraform has made the privacy login', () => {
  it('the migration stops and says what to do, instead of leaving the purge without a login', async () => {
    await root.pool.query('create database early owner paisaroll_app');
    expect(await pgError(migrate(connect('early', 'paisaroll_app'), { migrationsFolder }))).toMatch(
      /paisaroll_privacy does not exist: apply Terraform first/,
    );
  });
});

describe('with both logins', () => {
  let app: ReturnType<typeof connect>;
  let privacy: ReturnType<typeof connect>;
  const clock = new FakeClock('2031-01-01T00:00:00.000Z');
  const longAgo = new Date('2026-12-06T00:00:00.000Z');

  beforeAll(async () => {
    await root.pool.query(`create role paisaroll_privacy login password 'test'`);
    await root.pool.query('create database paisaroll owner paisaroll_app');
    app = connect('paisaroll', 'paisaroll_app');
    await migrate(app, { migrationsFolder });
    privacy = connect('paisaroll', 'paisaroll_privacy');
    const [user] = await app
      .insert(users)
      .values({
        phoneEnc: Buffer.alloc(8),
        phoneHmac: Buffer.alloc(32),
        referralCode: 'ABCDEFGH',
        status: 'deleted',
        deletedAt: longAgo,
      })
      .returning();
    await app
      .insert(consents)
      .values({ userId: user!.id, type: 'terms_privacy', status: 'granted', documentVersion: '1' });
    await app
      .insert(auditLog)
      .values({ at: longAgo, actorType: 'system', actor: 'test', action: 'due' });
  });

  const becomePurgeRole = (db: ReturnType<typeof connect>) =>
    db.transaction((tx) => tx.execute(sql`set local role paisaroll_consent_purge`));

  it("the app can't switch to the purge role", async () => {
    expect(await pgError(becomePurgeRole(app))).toMatch(/permission denied to set role/);
  });

  it("the app can add audit rows and consents, and can't change or delete either", async () => {
    for (const refused of [
      app.delete(auditLog),
      app.update(auditLog).set({ reason: 'changed' }),
      app.delete(consents),
      app.update(consents).set({ status: 'withdrawn' }),
    ]) {
      expect(await pgError(refused as unknown as Promise<unknown>)).toMatch(/permission denied/);
    }
    expect(await app.select().from(auditLog)).toHaveLength(1);
    expect(await app.select().from(consents)).toHaveLength(1);
  });

  it("the privacy login can't delete a consent as itself, only through the purge role", async () => {
    expect(await pgError(privacy.delete(consents) as unknown as Promise<unknown>)).toMatch(
      /permission denied/,
    );
  });

  it('the privacy login does the whole purge', async () => {
    const deps = { db: privacy, clock };
    await purgeExpired(deps);
    await purgeLeftStaff(deps);
    expect(await purgeKeptRecords(deps)).toMatchObject({ auditLog: 1, consents: 1 });
    expect(await app.select().from(consents)).toHaveLength(0);
  });

  it('the privacy login can erase an account: write to every table but the ledgers', async () => {
    const { rows } = await privacy.execute<{ name: string; ok: boolean }>(sql`
      select tablename as name,
        has_table_privilege('public.' || quote_ident(tablename), 'SELECT') and
        has_table_privilege('public.' || quote_ident(tablename), 'INSERT') and
        (tablename = 'consents' or
          has_table_privilege('public.' || quote_ident(tablename), 'UPDATE') and
          has_table_privilege('public.' || quote_ident(tablename), 'DELETE')) as ok
      from pg_tables where schemaname = 'public'`);
    expect(rows.length).toBeGreaterThan(30);
    expect(rows.filter((r) => !r.ok)).toEqual([]);
    await privacy.update(users).set({ name: null }).where(eq(users.status, 'deleted'));
  });

  it('a table added by a later migration is open to the privacy login too', async () => {
    await app.execute(sql`create table later (id int)`);
    await privacy.execute(sql`delete from later`);
  });
});
