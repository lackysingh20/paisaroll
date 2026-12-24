/**
 * Fills a local, empty Postgres with members at scale (docs/qa/query-plans.md): 12 closed cycles
 * each, made by the load test's own generator for the first few thousand and copied in SQL for the
 * rest, with new ids. Entries follow architecture.md §7's estimate (50–150 a member a month): the
 * PRD gives no daily rate.
 *   PERF_DATABASE_URL=postgres://… node --import tsx test/perf/seed.ts [members] [templates] [cycles]
 */
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import type { PoolClient } from 'pg';
import { REFERRAL_ALPHABET, REFERRAL_CODE_LENGTH } from '../../src/core/crypto';
import { seedHistory } from '../../src/modules/loadtest/history';
import { seedPhone } from '../../src/modules/loadtest/seed';
import { connect, SEEDED_AT } from './connect';

const [members = 100_000, templates = 2_000, cycles = 12] = process.argv.slice(2).map(Number);
const copies = members / templates;
if (!Number.isInteger(copies) || copies < 1)
  throw new Error('members must be a multiple of templates');

const { db, pool, deps } = connect();
const started = Date.now();
const step = (what: string) =>
  console.warn(`${((Date.now() - started) / 1000).toFixed(0).padStart(5)} s  ${what}`);

/** Copied tables, and the time column that puts rows in arrival order, as the app writes them. */
const TABLES: [table: string, order: string][] = [
  ['users', 'created_at'],
  ['consents', 'created_at'],
  ['financial_profiles', 'created_at'],
  ['assessments', 'created_at'],
  ['tracker_profiles', 'set_up_at'],
  ['balance_updates', 'at'],
  ['monthly_plans', 'created_at'],
  ['goals', 'created_at'],
  ['bills', 'created_at'],
  ['goal_deposits', 'created_at'],
  ['goal_milestones', 'reached_at'],
  ['entries', 'received_at'],
  ['bill_occurrences', 'settled_at'],
  ['sync_events', 'received_at'],
  ['no_spend_days', 'created_at'],
  ['streaks', 'updated_at'],
  ['streak_days', 'closed_at'],
  ['coin_ledger', 'created_at'],
  ['user_badges', 'earned_at'],
  ['weekly_checkins', 'created_at'],
  ['monthly_summaries', 'created_at'],
  ['insight_impressions', 'shown_on'],
];

/** The generator's ids end in the member's number and a counter (`createRng`): only that changes. */
const COPY_ID = `
  create or replace function pg_temp.copy_id(id uuid, k int) returns uuid
  language sql immutable parallel safe as $$
    select overlay(id::text placing
      lpad(to_hex(('x' || substr(id::text, 25, 6))::bit(24)::int + k * ${templates}), 6, '0')
      from 25 for 6)::uuid
  $$`;

async function copyTable(c: PoolClient, table: string, order: string) {
  const { rows } = await c.query<{ column_name: string; udt_name: string }>(
    `select column_name, udt_name from information_schema.columns
      where table_schema = 'public' and table_name = $1 order by ordinal_position`,
    [table],
  );
  const names = rows.map((r) => `"${r.column_name}"`).join(', ');
  const values = rows.map(({ column_name: n, udt_name: type }) => {
    if (table === 'users' && ['phone_enc', 'phone_hmac', 'referral_code'].includes(n))
      return `p."${n}"`;
    // Every copy keeps its member's order, after the copies before it.
    if (n === 'change_seq') return `t."${n}" + k * (select max(change_seq) from tmpl.entries)`;
    return type === 'uuid' ? `pg_temp.copy_id(t."${n}", k)` : `t."${n}"`;
  });
  const join =
    table === 'users'
      ? `join tmpl.phones p on p.n = ('x' || substr(t.id::text, 25, 6))::bit(24)::int + k * ${templates}`
      : '';
  // A month at a time, so the sort stays small on disk.
  const { rows: months } = await c.query<{ m: string }>(
    `select distinct date_trunc('month', "${order}")::text m from tmpl."${table}" order by 1`,
  );
  for (const { m } of months) {
    await c.query(
      `insert into "${table}" (${names}) select ${values.join(', ')}
         from tmpl."${table}" t cross join generate_series(1, ${copies - 1}) k ${join}
        where date_trunc('month', t."${order}") = '${m}' order by t."${order}"`,
    );
  }
}

function referralCode(n: number) {
  let code = '';
  for (let k = 0; k < REFERRAL_CODE_LENGTH; k += 1, n = Math.floor(n / 32)) {
    code = REFERRAL_ALPHABET[n % 32]! + code;
  }
  return code;
}

/** Sign-ins, notices and the purge's backlog, which the load generator doesn't make. */
const PLATFORM = [
  // One phone each, and an old one for 1 in 10; 1 in 100 of those is past its 90 days.
  `insert into devices (id, user_id, install_id, platform, app_version, active, first_seen_at, last_seen_at)
   select gen_random_uuid(), id, gen_random_uuid(), 'android', '1.0.0', true, created_at, $1 from users`,
  `insert into devices (id, user_id, install_id, platform, app_version, active, first_seen_at, last_seen_at)
   select gen_random_uuid(), id, gen_random_uuid(), 'android', '1.0.0', false, created_at,
          $1::timestamptz - make_interval(days => case when random() < 0.1 then 91 else 30 end)
     from users where random() < 0.1`,
  // A refresh a day for 60 days; 1 in 60 ended more than 30 days ago.
  `insert into sessions (id, family_id, user_id, device_id, token_hash, created_at, expires_at, rotated_at)
   select gen_random_uuid(), d.id, d.user_id, d.id, sha256(gen_random_uuid()::text::bytea),
          $1::timestamptz - make_interval(days => n), $1::timestamptz - make_interval(days => n - 29),
          case when n > 0 then $1::timestamptz - make_interval(days => n - 1) end
     from generate_series(59, 0, -1) n cross join devices d where d.active`,
  // Two streak freezes for half the members, one of them used.
  `insert into streak_freezes (id, user_id, coin_entry_id, purchased_at, used_for_day)
   select gen_random_uuid(), u.id, c.id, $1::timestamptz - make_interval(days => 40 * n),
          case when n = 2 then ($1::timestamptz - interval '45 days')::date end
     from generate_series(2, 1, -1) n cross join users u
     cross join lateral (select id from coin_ledger where user_id = u.id limit 1) c
    where get_byte(u.phone_hmac, 0) < 128`,
  // Thirty days of sent pushes.
  `insert into notifications (id, user_id, kind, channel, dedupe_key, status, scheduled_for, sent_at, variant, created_at)
   select gen_random_uuid(), u.id, 'N12', 'push', 'N12:' || n, 'sent',
          $1::timestamptz - make_interval(days => n), $1::timestamptz - make_interval(days => n), 'v1',
          $1::timestamptz - make_interval(days => n)
     from generate_series(30, 1, -1) n cross join users u`,
  `insert into otp_requests (id, phone_hmac, purpose, channel, code_hash, created_at, expires_at)
   select gen_random_uuid(), u.phone_hmac, 'login', 'sms', sha256(u.phone_hmac),
          $1::timestamptz - make_interval(days => 31 - n), $1::timestamptz - make_interval(days => 31 - n)
     from generate_series(0, 2) n cross join users u where random() < 0.3`,
  `insert into rate_limits (key, window_start, count)
   select 'k' || n, $1::timestamptz - make_interval(mins => (n % 2900)::int), 1 from generate_series(1, 1000000) n`,
  `insert into audit_log (id, at, actor_type, actor, action, target_user_id)
   select gen_random_uuid(), $1::timestamptz - make_interval(days => n), 'system', 'perf', 'perf.row', u.id
     from generate_series(1100, 0, -100) n cross join users u where random() < 0.4`,
  `insert into webhook_events (provider, event_id, received_at)
   select 'perf', n::text, $1::timestamptz - make_interval(days => (n % 92)::int) from generate_series(1, 200000) n`,
  `insert into privacy_requests (id, user_id, kind, status, requested_at, due_at, completed_at)
   select gen_random_uuid(), id, 'export', 'expired', $1::timestamptz - make_interval(days => (random() * 370)::int),
          $1, $1 from users where random() < 0.1`,
  `insert into statements (id, user_id, consent_id, status, uploaded_at)
   select gen_random_uuid(), c.user_id, c.id, 'applied', c.created_at from consents c
    where c.type = 'terms_privacy'`,
];

try {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../../../packages/db/migrations', import.meta.url)),
  });
  const out = await seedHistory(deps, { users: templates, seed: 1, cycles });
  step(`${templates} members made, ${out.entries} entries`);

  if (copies > 1) {
    const c = await pool.connect();
    try {
      await c.query(COPY_ID);
      await c.query('create schema tmpl');
      await c.query(
        'create table tmpl.phones (n int primary key, phone_enc bytea, phone_hmac bytea, referral_code text)',
      );
      for (let from = templates + 1; from <= members; from += 5_000) {
        const n = Array.from({ length: Math.min(5_000, members - from + 1) }, (_, i) => from + i);
        await c.query(
          'insert into tmpl.phones select * from unnest($1::int[], $2::bytea[], $3::bytea[], $4::text[])',
          [
            n,
            n.map((i) => deps.phoneCipher.encrypt(seedPhone(i))),
            n.map((i) => deps.phoneHash(seedPhone(i))),
            n.map(referralCode),
          ],
        );
      }
      for (const [t] of TABLES) await c.query(`create table tmpl."${t}" as table "${t}"`);
      // Rows are copied without their checks and plain indexes, which are built once at the end.
      await c.query(
        `set session_replication_role = replica; set maintenance_work_mem = '1GB'; set work_mem = '512MB'`,
      );
      const { rows: plain } = await c.query<{ name: string; def: string }>(
        `select i.relname as name, pg_get_indexdef(x.indexrelid) as def
           from pg_index x join pg_class i on i.oid = x.indexrelid join pg_class t on t.oid = x.indrelid
           join pg_namespace n on n.oid = t.relnamespace
          where n.nspname = 'public' and t.relname = any($1)
            and not exists (select from pg_constraint k where k.conindid = x.indexrelid)`,
        [TABLES.map(([t]) => t)],
      );
      for (const i of plain) await c.query(`drop index "${i.name}"`);
      for (const [t, order] of TABLES) {
        await copyTable(c, t, order);
        step(`copied ${t}`);
      }
      await c.query('drop schema tmpl cascade');
      for (const i of plain) await c.query(i.def);
      step(`${plain.length} indexes built`);
      await c.query(`select setval('entry_change_seq', (select max(change_seq) from entries))`);
    } finally {
      c.release();
    }
  }
  for (const q of PLATFORM) await pool.query(q.replaceAll('$1', `'${SEEDED_AT}'`));
  step('sign-ins, notices and purge backlog made');
  await pool.query('vacuum analyze');
  step('vacuumed and analyzed');
  const { rows } = await pool.query(
    `select relname as table, reltuples::bigint as rows, pg_size_pretty(pg_total_relation_size(oid)) as size
       from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and reltuples > 0
      order by pg_total_relation_size(oid) desc`,
  );
  console.warn(rows.map((r) => `${r.table}\t${r.rows}\t${r.size}`).join('\n'));
} finally {
  await pool.end();
}
