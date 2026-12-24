/**
 * PROPOSED (N126; security.md §8.1): migrations run as their own database login, and the login the
 * services use can't change the database's structure. Runs in its own Postgres set up the way Cloud
 * SQL is: three logins, none a superuser, and cloudsqlsuperuser owns the database.
 */
import { createDb, schema } from '@paisaroll/db';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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
  await root.pool.query(`
    create role cloudsqlsuperuser createrole createdb;
    create role paisaroll_migrate login password 'test' createrole createdb in role cloudsqlsuperuser;
    create role paisaroll_privacy login password 'test' in role cloudsqlsuperuser`);
});
afterAll(async () => {
  await Promise.all(open.map(({ pool }) => pool.end()));
  await container.stop();
});

const migrateAs = async (database: string) => {
  await root.pool.query(`create database ${database} owner cloudsqlsuperuser`);
  const db = connect(database, 'paisaroll_migrate');
  return { db, run: migrate(db, { migrationsFolder }) };
};

describe('before the logins are ready, the migration stops and says what to do', () => {
  it('no app login', async () => {
    expect(await pgError((await migrateAs('no_app')).run)).toMatch(
      /paisaroll_app does not exist: apply Terraform first/,
    );
  });

  it('a service login that Cloud SQL still lets change the structure', async () => {
    await root.pool.query(
      `create role paisaroll_app login password 'test' in role cloudsqlsuperuser`,
    );
    expect(await pgError((await migrateAs('app_too_strong')).run)).toMatch(
      /paisaroll_app can still change the structure/,
    );
    await root.pool.query('revoke cloudsqlsuperuser from paisaroll_app');
    expect(await pgError((await migrateAs('privacy_too_strong')).run)).toMatch(
      /paisaroll_privacy can still change the structure/,
    );
    await root.pool.query('revoke cloudsqlsuperuser from paisaroll_privacy');
  });
});

describe('with the three logins', () => {
  let app: ReturnType<typeof connect>;
  let privacy: ReturnType<typeof connect>;
  let owner: ReturnType<typeof connect>;

  beforeAll(async () => {
    const { db, run } = await migrateAs('paisaroll');
    await run;
    owner = db;
    app = connect('paisaroll', 'paisaroll_app');
    privacy = connect('paisaroll', 'paisaroll_privacy');
  });

  it('the migration login owns every table', async () => {
    const { rows } = await owner.execute(
      sql`select tablename from pg_tables where schemaname = 'public' and tableowner <> 'paisaroll_migrate'`,
    );
    expect(rows).toEqual([]);
  });

  it.each([
    'create table extra (id int)',
    'create schema extra',
    'alter table users add column extra text',
    'drop table users',
    'truncate users',
    'create index extra on users (name)',
    'alter table consents disable trigger all',
    'drop trigger consents_append_only on consents',
    'create or replace function consents_append_only() returns trigger language plpgsql as $$ begin return old; end $$',
    'delete from drizzle.__drizzle_migrations',
    'set role paisaroll_migrate',
    'set role paisaroll_consent_purge',
  ])('the app can’t: %s', async (statement) => {
    expect(await pgError(app.execute(sql.raw(statement)))).toMatch(
      /permission denied|must be owner/,
    );
  });

  it('the app can’t give itself a right it lacks', async () => {
    // Postgres only warns, so look at the result.
    await app.execute(sql`grant delete on consents to paisaroll_app`);
    expect(await pgError(app.delete(consents) as unknown as Promise<unknown>)).toMatch(
      /permission denied/,
    );
  });

  it('the privacy job can’t change the structure either', async () => {
    for (const statement of [
      'create table extra (id int)',
      'alter table consents disable trigger all',
    ]) {
      expect(await pgError(privacy.execute(sql.raw(statement)))).toMatch(
        /permission denied|must be owner/,
      );
    }
  });

  it('the app reads and writes every table, but only adds to the two ledgers', async () => {
    const { rows } = await app.execute<Record<'name' | 'can', string>>(sql`
      select tablename as name, concat_ws(',',
        case when has_table_privilege('public.' || quote_ident(tablename), 'SELECT') then 'select' end,
        case when has_table_privilege('public.' || quote_ident(tablename), 'INSERT') then 'insert' end,
        case when has_table_privilege('public.' || quote_ident(tablename), 'UPDATE') then 'update' end,
        case when has_table_privilege('public.' || quote_ident(tablename), 'DELETE') then 'delete' end
      ) as can from pg_tables where schemaname = 'public'`);
    expect(rows.length).toBeGreaterThan(30);
    const ledgers = ['audit_log', 'consents'];
    for (const { name, can } of rows) {
      expect(can, name).toBe(
        ledgers.includes(name) ? 'select,insert' : 'select,insert,update,delete',
      );
    }
    const [user] = await app
      .insert(users)
      .values({
        phoneEnc: Buffer.alloc(8),
        phoneHmac: Buffer.alloc(32),
        referralCode: 'ABCDEFGH',
      })
      .returning();
    await app
      .insert(consents)
      .values({ userId: user!.id, type: 'terms_privacy', status: 'granted', documentVersion: '1' });
    await app
      .insert(auditLog)
      .values({ at: new Date(), actorType: 'system', actor: 'test', action: 'test' });
  });

  it('a table or counter added by a later migration works for the app at once', async () => {
    await owner.execute(sql`create table later (id serial primary key, note text)`);
    await app.execute(sql`insert into later (note) values ('x')`);
    await app.execute(sql`update later set note = 'y'`);
    await app.execute(sql`delete from later`);
  });
});
