import { schema } from '@paisaroll/db';
import { eq, getTableColumns, getTableName, is, type Column } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../src/core/deps';
import { eraseDueAccounts, requestDeletion } from '../../src/modules/privacy';
import { ERASED_TABLES, KEPT, KEPT_UNLINKED } from '../../src/modules/privacy/erasure';
import { testJobsConfig } from '../support/config';
import { useHarness, uuid } from '../support/harness';

/**
 * Account deletion is complete (retention.md §3, §7.3): every table of `packages/db` is erased,
 * goes with its parent, is kept for its period, or holds nothing tied to an account. A new table
 * fails until someone decides. The run is then checked on Postgres against a member with a value in
 * every column of every erased table, filled from the schema, so a new column is covered too.
 */
const h = useHarness();

/** Goes when its parent row goes (`on delete cascade`). */
const ERASED_WITH_PARENT = ['goal_milestones', 'bill_occurrences'];

/** Kept, and why (retention.md §3.1, §3.2). `users` stays as a pseudonymised row. */
const PSEUDONYMISED = ['users'];

/** No link to an account, so nothing to erase. */
const NOT_LINKED: Record<string, string> = {
  app_config: 'Settings we publish',
  benchmark_versions: 'Reference data versions',
  content: 'Our own texts',
  fraud_markers: 'Keyed hashes the erasure itself writes; kept 12 months (§7.3)',
  funnel_counters: 'Daily counts with no user, device or IP',
  otp_lockouts: 'Keyed by a hash of a number; ages out a day after the lock ends (§3.1)',
  otp_requests: 'Keyed by a hash of a number; ages out after 30 days (§3.1)',
  parser_corrections: 'Phrases stored with no link to any user (consents.md §4.4)',
  rate_limits: 'Security counters; age out a day after the window (§3.1)',
  staff_users: 'Staff accounts',
  webhook_events: 'Provider event ids only; 90 days (§3.1)',
};

const tables = (Object.values(schema).filter((t) => is(t, PgTable)) as PgTable[]).map((table) => ({
  table,
  name: getTableName(table),
}));
const filled = [...ERASED_TABLES, ...ERASED_WITH_PARENT];

/** A value for any column. Text carries a mark that must be gone afterwards. */
function sample(column: Column, name: string): unknown {
  if (column.enumValues?.length) return column.enumValues[0];
  if (column.getSQLType() === 'uuid') return randomUUID();
  switch (column.dataType) {
    case 'date':
      return h.clock.now();
    case 'number':
    case 'bigint':
      return 1;
    case 'boolean':
      return false;
    case 'json':
      return { mark: `mine-${name}` };
    case 'array':
      return [`mine-${name}`];
    case 'custom':
      return Buffer.from(`mine-${name}`);
    default:
      if (column.getSQLType() === 'date') return '2026-12-06';
      if (column.getSQLType().startsWith('time')) return '21:00';
      return `mine-${name}-${column.name}`;
  }
}

/** One row in every erased table, each column filled, linked to the member and to each other. */
async function fillEveryTable(userId: string) {
  const ids = new Map<string, Record<string, unknown>>();
  const [benchmark] = await h.db
    .insert(schema.benchmarkVersions)
    .values({ version: 'test', sourceSha256: 'test' })
    .returning();
  ids.set('benchmark_versions', benchmark!);
  const todo = tables.filter((t) => filled.includes(t.name));
  const names = new Set(todo.map((t) => t.name));
  while (todo.length > 0) {
    const next = todo.findIndex(({ table, name }) =>
      getTableConfig(table).foreignKeys.every((fk) => {
        const parent = getTableName(fk.reference().foreignTable);
        return parent === name || !names.has(parent) || ids.has(parent);
      }),
    );
    if (next < 0) throw new Error(`foreign keys in a circle: ${todo.map((t) => t.name).join()}`);
    const { table, name } = todo.splice(next, 1)[0]!;
    const row: Record<string, unknown> = {};
    for (const [key, column] of Object.entries(getTableColumns(table))) {
      if (column.generated || column.generatedIdentity) continue;
      row[key] = sample(column, name);
    }
    for (const fk of getTableConfig(table).foreignKeys) {
      const { columns, foreignColumns, foreignTable } = fk.reference();
      const parent = getTableName(foreignTable);
      columns.forEach((c, i) => {
        const key = Object.entries(getTableColumns(table)).find(([, v]) => v === c)![0];
        const foreignKey = Object.entries(getTableColumns(foreignTable)).find(
          ([, v]) => v === foreignColumns[i],
        )![0];
        if (parent === 'users') row[key] = userId;
        else if (parent === name) row[key] = null;
        else if (parent === 'consents') row[key] = consentId;
        else row[key] = ids.get(parent)?.[foreignKey] ?? null;
      });
    }
    const [saved] = await h.db
      .insert(table)
      .values(row as never)
      .returning();
    ids.set(name, saved!);
  }
}
let consentId = '';

/** Every row of the database as text. */
async function dump(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const { name } of tables) {
    const { rows } = await h.pool.query<{ row: string }>(`select t::text as row from ${name} t`);
    out[name] = rows.map((r) => r.row).join('\n');
  }
  return out;
}

const tablesWith = (db: Record<string, string>, text: string) =>
  Object.keys(db).filter((name) => db[name]!.includes(text));

describe('erasure is complete (retention.md §3, §7.3)', () => {
  it('every table has a decision', () => {
    const decided = [
      ...ERASED_TABLES,
      ...ERASED_WITH_PARENT,
      ...KEPT,
      ...KEPT_UNLINKED,
      ...PSEUDONYMISED,
      ...Object.keys(NOT_LINKED),
    ];
    expect([...decided].sort()).toEqual(tables.map((t) => t.name).sort());
  });

  it('nothing of a member with a value in every column is left, except what is kept', async () => {
    const PHONE = '+919876543210';
    const deviceId = uuid();
    const me = await h.signIn(PHONE, { deviceId });
    const other = await h.signIn('+919811111111');
    await h.call('PATCH', '/me', {
      token: me.tokens.accessToken,
      body: { name: 'Asha Rao', email: 'asha@example.com' },
    });
    const [grant] = await h.db
      .select()
      .from(schema.consents)
      .where(eq(schema.consents.userId, me.user.id));
    consentId = grant!.id;
    const [before] = await h.db.select().from(schema.users).where(eq(schema.users.id, me.user.id));

    await fillEveryTable(me.user.id);
    const full = await dump();
    const mark = me.user.id;
    for (const table of ERASED_TABLES) expect(full[table], table).toContain(mark);
    for (const table of ERASED_WITH_PARENT) expect(full[table], table).not.toBe('');

    await requestDeletion(h.deps, me.user.id, 'under_18');
    h.clock.set('2027-01-04T18:30:00.000Z'); // 00:00 IST on day 30
    const jobs = buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
    });
    expect(await eraseDueAccounts(jobs)).toEqual({ erased: 1, failed: 0 });

    const left = await dump();
    for (const table of ERASED_WITH_PARENT) expect(left[table], table).toBe('');
    const kept = ['users', ...KEPT_UNLINKED, 'consents'];
    expect(tablesWith(left, me.user.id).filter((t) => !kept.includes(t))).toEqual([]);
    // Bytes are written in hex.
    const hex = (b: Buffer | string) => Buffer.from(b).toString('hex');
    for (const personal of [
      'mine-',
      hex('mine-'),
      'Asha Rao',
      'asha@example.com',
      PHONE.slice(3),
      before!.referralCode,
      hex(before!.phoneEnc),
    ]) {
      expect(tablesWith(left, personal), personal).toEqual([]);
    }
    // The hash of the number: the fraud marker (12 months) and the OTP record (30 days).
    expect(tablesWith(left, hex(before!.phoneHmac)).sort()).toEqual([
      'fraud_markers',
      'otp_requests',
    ]);
    // The install: proof of consent (3 years) and the OTP record (30 days).
    expect(tablesWith(left, deviceId).sort()).toEqual(['consents', 'otp_requests']);

    // The other member is untouched.
    const [stays] = await h.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, other.user.id));
    expect(stays).toMatchObject({ status: 'active' });
    expect(tablesWith(left, other.user.id)).toEqual(
      expect.arrayContaining(['consents', 'devices', 'sessions', 'users']),
    );
  });
});
