/**
 * Local admin console backend, for development and screenshots only. Never deployed.
 *
 *   pnpm --filter @paisaroll/api exec tsx test/support/admin-dev.ts      (needs Docker)
 *   pnpm dev:admin                                                       (Vite proxies /admin here)
 *
 * Starts Postgres 17 with the real migrations, signs a few made-up users up through the real OTP
 * routes, and serves the real admin routes on 127.0.0.1:8081. Every request is signed by a FakeIap
 * key the verifier trusts, standing in for Google's IAP: the verifier still checks the signature,
 * so nothing here is an unsigned bypass. ADMIN_DEV_ROLE picks the staff role (viewer, support,
 * admin; default admin).
 *
 * Routes M3 hasn't built yet (queues, config, content, audit) answer GETs with fixed sample data,
 * so their screens can be seen. Writes to them answer 404 as the real admin-api does today.
 */
import { serve } from '@hono/node-server';
import { getHealth } from '@paisaroll/contracts';
import { createDb, schema } from '@paisaroll/db';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createAdminRoutes, createIapVerifier } from '../../src/admin';
import { IAP_HEADER } from '../../src/admin/iap';
import { createApp } from '../../src/app';
import { systemClock } from '../../src/core/clock';
import { buildDeps } from '../../src/core/deps';
import { createRouter, notFound, onError, requestContext } from '../../src/core/http';
import { createLogger } from '../../src/core/logger';
import { TestOtpSender } from '../../src/modules/auth/otp-sender';
import { TestAttestationVerifier } from '../../src/modules/devices/attestation';
import { testConfig } from './config';
import { FakeIap, TEST_IAP_AUDIENCE } from './iap';

const PORT = 8081;
const ROLES = ['viewer', 'support', 'admin'] as const;
const role = (process.env.ADMIN_DEV_ROLE ?? 'admin') as (typeof ROLES)[number];
if (!ROLES.includes(role)) throw new Error(`ADMIN_DEV_ROLE must be one of ${ROLES.join(', ')}`);

const migrationsFolder = fileURLToPath(
  new URL('../../../../packages/db/migrations', import.meta.url),
);

process.stdout.write('Starting Postgres 17…\n');
const container = await new PostgreSqlContainer('postgres:17-alpine').start();
const { db, pool } = createDb({ connectionString: container.getConnectionUri() });
await migrate(db, { migrationsFolder });

const logger = createLogger({ level: 'warn', service: 'admin-api', env: 'test' });
const sender = new TestOtpSender('test');
const deps = buildDeps({
  config: testConfig(),
  db,
  logger,
  clock: systemClock,
  otpSender: sender,
  attestation: new TestAttestationVerifier('test'),
});

// Made-up people for local screens only.
const app = createApp(deps);
async function signUp(phone: string, platform: 'android' | 'ios') {
  const deviceId = randomUUID();
  const json = {
    'content-type': 'application/json',
    'x-forwarded-for': '203.0.113.10, 35.191.0.1',
  };
  const sent = await app.request('/auth/otp/send', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ phone, deviceId }),
  });
  const { otpRequestId } = (await sent.json()) as { otpRequestId: string };
  const res = await app.request('/auth/otp/verify', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({
      otpRequestId,
      phone,
      code: sender.lastCodeFor(phone),
      device: { deviceId, platform, appVersion: '1.0.0', model: 'Test', osVersion: '16' },
      consents: [
        { type: 'terms_privacy', documentVersion: '1.0' },
        { type: 'account_updates', documentVersion: '1.0' },
      ],
    }),
  });
  if (res.status !== 200) throw new Error(`sign-up failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { user: { id: string } }).user.id;
}

const asha = await signUp('+919876543210', 'android');
const ravi = await signUp('+919812345678', 'ios');
await db
  .update(schema.users)
  .set({ name: 'Asha Rao', email: 'asha.rao@example.com' })
  .where(eq(schema.users.id, asha));
await db.insert(schema.coinLedger).values([
  { userId: asha, type: 'earn', reason: 'tracker_setup', coins: 50, on: '2026-12-01' },
  { userId: asha, type: 'earn', reason: 'first_goal', coins: 20, on: '2026-12-02' },
]);
const day = 86_400_000;
await db.insert(schema.privacyRequests).values({
  userId: asha,
  kind: 'export',
  status: 'queued',
  dueAt: new Date(Date.now() + 70 * 3_600_000),
});

const iap = new FakeIap('dev-key');
const sub = `accounts.google.com:${randomUUID()}`;
const email = `dev-${role}@paisaroll.test`;
const [staff] = await db
  .insert(schema.staffUsers)
  .values({ email, sub, role, active: true, createdBy: 'admin-dev' })
  .returning({ id: schema.staffUsers.id });

const admin = createRouter();
admin.use('*', requestContext(logger));
admin.onError(onError(logger));
admin.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
admin.route(
  '/',
  createAdminRoutes({
    db,
    clock: systemClock,
    logger,
    phoneCipher: deps.phoneCipher,
    phoneHash: deps.phoneHash,
    iap: createIapVerifier({
      audience: TEST_IAP_AUDIENCE,
      clock: systemClock,
      fetchJwks: iap.fetchJwks,
    }),
  }),
);
admin.notFound((c) => c.json(notFound(c.get('requestId')), 404));

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const page = (items: unknown[]) => ({ items, nextCursor: null });
const SAMPLES: Record<string, unknown> = {
  '/admin/privacy/requests': page([
    {
      id: randomUUID(),
      userId: ravi,
      kind: 'export',
      status: 'queued',
      requestedAt: ago(75 * 3_600_000),
      dueBy: ago(3 * 3_600_000),
    },
    {
      id: randomUUID(),
      userId: asha,
      kind: 'export',
      status: 'queued',
      requestedAt: ago(2 * 3_600_000),
      dueBy: ago(-70 * 3_600_000),
    },
    {
      id: randomUUID(),
      userId: ravi,
      kind: 'delete',
      status: 'scheduled',
      requestedAt: ago(2 * day),
      dueBy: ago(-28 * day),
    },
  ]),
  '/admin/referrals/review': page([
    {
      id: randomUUID(),
      referrerId: asha,
      friendId: ravi,
      status: 'pending_review',
      flags: ['repeat_device', 'attestation_failed'],
      createdAt: ago(3_600_000),
    },
  ]),
  '/admin/config': {
    version: 1,
    flags: { plusEnabled: false, partnerProductsEnabled: false },
    values: {
      'consent.terms_privacy.version': '1.0',
      'consent.marketing.version': '1.0',
      sync_epoch: 1,
    },
    minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
    publishedAt: ago(5 * day),
    publishedBy: 'admin@paisaroll.test',
  },
  '/admin/content': page([
    {
      key: 'faq.coins.cash',
      locale: 'en',
      kind: 'faq',
      body: 'Coins have no cash value. You cannot buy them or turn them into money.',
      version: 2,
      updatedAt: ago(day),
      updatedBy: 'admin@paisaroll.test',
    },
    {
      key: 'legal.not_adviser',
      locale: 'en',
      kind: 'legal',
      body: 'PaisaRoll is not a bank, NBFC or SEBI-registered adviser.',
      version: 1,
      updatedAt: ago(5 * day),
      updatedBy: 'admin@paisaroll.test',
    },
  ]),
  '/admin/audit': page([
    {
      id: randomUUID(),
      at: ago(600_000),
      actorType: 'staff',
      actor: staff!.id,
      action: 'user.reveal',
      targetUserId: asha,
      reason: 'Support request: Ticket 4821, cannot sign in',
    },
    {
      id: randomUUID(),
      at: ago(900_000),
      actorType: 'staff',
      actor: staff!.id,
      action: 'staff.bind',
      targetUserId: null,
      reason: null,
    },
  ]),
};

serve({
  hostname: '127.0.0.1',
  port: PORT,
  fetch: (request: Request) => {
    const url = new URL(request.url);
    const sample = SAMPLES[url.pathname];
    if (request.method === 'GET' && sample) return Response.json(sample);
    const headers = new Headers(request.headers);
    headers.set(IAP_HEADER, iap.assertion({ sub, email }, Math.floor(Date.now() / 1000)));
    return admin.fetch(new Request(request, { headers }));
  },
});
process.stdout.write(`admin-api (dev) on http://127.0.0.1:${PORT} as ${email} (${role}).\n`);
process.stdout.write('Made-up users: +91 98765 43210 (Asha Rao), +91 98123 45678.\n');

const stop = async () => {
  await pool.end();
  await container.stop();
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
