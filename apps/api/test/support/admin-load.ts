/**
 * Local admin-api for `load/scenarios/admin.js` only (load/README.md). Never deployed.
 *
 *   pnpm --filter @paisaroll/api exec tsx test/support/admin-load.ts      (needs Docker)
 *
 * The real admin routes on 127.0.0.1:8081 with production's pool of 2, on a throwaway Postgres 17
 * with made-up members, a review queue, a privacy queue and 500,000 audit rows. `x-load-staff: <n>`
 * picks one of 50 staff, and the request is signed for them by a FakeIap key the verifier trusts, as
 * in admin-dev.ts: the verifier still checks the signature.
 */
import { serve } from '@hono/node-server';
import { createDb, schema } from '@paisaroll/db';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { createAdminRoutes, createIapVerifier } from '../../src/admin';
import { IAP_HEADER } from '../../src/admin/iap';
import { createAdminApp } from '../../src/app';
import { systemClock } from '../../src/core/clock';
import { buildDeps } from '../../src/core/deps';
import { createLogger } from '../../src/core/logger';
import { TestOtpSender } from '../../src/modules/auth/otp-sender';
import { TestAttestationVerifier } from '../../src/modules/devices/attestation';
import { seedLoadUsers } from '../../src/modules/loadtest/seed';
import { testConfig } from './config';
import { FakeIap, TEST_IAP_AUDIENCE } from './iap';

const PORT = 8081;
const STAFF = 50;
const MEMBERS = 500;
const AUDIT_ROWS = 500_000;

process.stdout.write('Starting Postgres 17 and filling it, about 30 s…\n');
const container = await new PostgreSqlContainer('mirror.gcr.io/library/postgres:17-alpine').start();
const { db, pool } = createDb({ connectionString: container.getConnectionUri(), max: 2 });
await migrate(db, {
  migrationsFolder: fileURLToPath(new URL('../../../../packages/db/migrations', import.meta.url)),
});
const logger = createLogger({ level: 'error', service: 'admin-api', env: 'test' });
const deps = buildDeps({
  config: testConfig(),
  db,
  logger,
  clock: systemClock,
  otpSender: new TestOtpSender('test'),
  attestation: new TestAttestationVerifier('test'),
});

await seedLoadUsers(deps, MEMBERS);
const staff = await db
  .insert(schema.staffUsers)
  .values(
    Array.from({ length: STAFF }, (_, i) => ({
      email: `load-${i}@paisaroll.test`,
      sub: `accounts.google.com:load-${i}`,
      role: 'admin' as const,
      createdBy: 'admin-load',
    })),
  )
  .returning({ id: schema.staffUsers.id });
await db.execute(sql`
  insert into referrals (referrer_id, friend_id, attribution, status, flags, created_at)
  select (array_agg(id) over ())[1 + n % 40], id, 'typed', 'pending_review',
    array['attestation_failed'], now() - n * interval '1 hour'
  from (select id, row_number() over (order by id)::int as n from users) u where n > 40 and n <= 240`);
await db.execute(sql`
  insert into privacy_requests (user_id, kind, status, due_at)
  select id, 'export', 'ready', now() - interval '1 day' from users`);
// A year of 50 staff: mostly reveals, and one export in a thousand.
await db.execute(sql`
  insert into audit_log (at, actor_type, actor, action, target_user_id, reason, details)
  select now() - n * interval '1 minute', 'staff',
    (${sql.param(staff.map((s) => s.id))}::text[])[1 + n % ${STAFF}],
    case when n % 1000 = 0 then 'audit.export' when n % 5 = 0 then 'user.sessions.revoke'
      else 'user.reveal' end,
    (select array_agg(id) from users)[1 + n % ${MEMBERS}],
    'Support request: Ticket ' || n || ', cannot sign in', '{"requestId":"admin-load"}'
  from generate_series(1, ${AUDIT_ROWS}) n`);
await db.execute(sql`analyze`);

const iap = new FakeIap('load-key');
const admin = createAdminApp(
  { logger },
  createAdminRoutes({
    db,
    clock: systemClock,
    logger,
    phoneCipher: deps.phoneCipher,
    phoneHash: deps.phoneHash,
    exportStore: null,
    exportReadyNotice: async () => {},
    iap: createIapVerifier({
      audience: TEST_IAP_AUDIENCE,
      clock: systemClock,
      fetchJwks: iap.fetchJwks,
    }),
  }),
);
serve({
  hostname: '127.0.0.1',
  port: PORT,
  fetch: (request: Request) => {
    const n = Number(request.headers.get('x-load-staff') ?? 0) % STAFF;
    const who = { sub: `accounts.google.com:load-${n}`, email: `load-${n}@paisaroll.test` };
    const headers = new Headers(request.headers);
    headers.set(IAP_HEADER, iap.assertion(who, Math.floor(Date.now() / 1000)));
    return admin.fetch(new Request(request, { headers }));
  },
});
process.stdout.write(`admin-api (load) on http://127.0.0.1:${PORT} with ${STAFF} staff.\n`);

const stop = async () => {
  await pool.end();
  await container.stop();
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
