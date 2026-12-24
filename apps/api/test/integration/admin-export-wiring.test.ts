import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAdminRoutes, createIapVerifier } from '../../src/admin';
import { IAP_HEADER } from '../../src/admin/iap';
import { createAdminApp } from '../../src/app';
import { buildAdminDeps } from '../../src/core/deps';
import { readAdminConfig } from '../../src/core/env';
import { TEST_ENV } from '../support/config';
import { useHarness } from '../support/harness';
import { FakeIap, TEST_IAP_AUDIENCE } from '../support/iap';
import { nextPhone } from './domain/helpers';

/**
 * A-05 retry through admin-api as `entrypoints/admin.ts` builds it: `readAdminConfig` →
 * `buildAdminDeps` → `createAdminApp` (conflict log 91). Cloud Storage and the metadata server are
 * a fake `fetch`, so the real GCS adapter runs without a bucket.
 */
const h = useHarness();
const HOUR = 3_600_000;
const BUCKET = 'paisaroll-test-exports';
const REASON = 'Ticket 6120: export not ready after 72 hours';
/** The build runs after the answer. Ends sooner when it's done; vitest's 1 s is short on a busy box. */
const BUILD_WAIT = { timeout: 20_000 };

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Answers the metadata server and Cloud Storage; every other request goes to the real fetch. */
function fakeGoogle() {
  const uploads: { url: string; body: string }[] = [];
  const realFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    if (url.startsWith('http://metadata.google.internal/')) {
      return url.includes('/token')
        ? Response.json({ access_token: 'tkn', expires_in: 3600 })
        : new Response('run-admin-api@paisaroll-test.iam.gserviceaccount.com');
    }
    if (url.startsWith('https://storage.googleapis.com/upload/')) {
      uploads.push({ url, body: String(init.body) });
      return Response.json({ name: 'x' });
    }
    return realFetch(input, init);
  }) as typeof fetch);
  return uploads;
}

function adminApi(env: Record<string, string>) {
  const config = readAdminConfig({ ...TEST_ENV, IAP_AUDIENCE: TEST_IAP_AUDIENCE, ...env });
  const deps = buildAdminDeps({ config, db: h.db, logger: h.deps.logger, clock: h.clock });
  const iap = new FakeIap();
  const verifier = createIapVerifier({
    audience: TEST_IAP_AUDIENCE,
    clock: h.clock,
    fetchJwks: iap.fetchJwks,
  });
  const app = createAdminApp(deps, createAdminRoutes({ ...deps, iap: verifier }));
  return { app, iap };
}

async function overdueExport() {
  const { user } = await h.signIn(nextPhone());
  const [row] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId: user.id,
      kind: 'export',
      status: 'queued',
      requestedAt: new Date(h.clock.now().getTime() - 73 * HOUR),
      dueAt: new Date(h.clock.now().getTime() - HOUR),
    })
    .returning();
  return row!;
}

async function retryAsSupport(api: ReturnType<typeof adminApi>, id: string) {
  const [staff] = await h.db
    .insert(schema.staffUsers)
    .values({
      email: 'support.one@paisaroll.com',
      role: 'support',
      sub: 'accounts.google.com:1',
      createdBy: 'test',
    })
    .returning();
  const assertion = api.iap.assertion(
    { sub: staff!.sub!, email: staff!.email },
    Math.floor(h.clock.now().getTime() / 1000),
  );
  return api.app.request(`/admin/privacy/requests/${id}/retry`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', [IAP_HEADER]: assertion },
    body: JSON.stringify({ reason: REASON }),
  });
}

const statusOf = async (id: string) =>
  (
    await h.db
      .select({ status: schema.privacyRequests.status })
      .from(schema.privacyRequests)
      .where(eq(schema.privacyRequests.id, id))
  )[0]!.status;

describe('admin-api wiring of the A-05 retry build (conflict log 91)', () => {
  it('with EXPORTS_BUCKET, uploads the file to that bucket and plans N04', async () => {
    const uploads = fakeGoogle();
    const api = adminApi({ EXPORTS_BUCKET: BUCKET });
    const r = await overdueExport();

    const res = await retryAsSupport(api, r.id);

    expect(res.status).toBe(200);
    await vi.waitFor(async () => expect(await statusOf(r.id)).toBe('ready'), BUILD_WAIT);
    // The notice is written after the export is marked ready, in its own transaction.
    await vi.waitFor(
      async () => expect(await h.db.$count(schema.notifications)).toBeGreaterThan(0),
      BUILD_WAIT,
    );
    expect(uploads).toHaveLength(1);
    expect(uploads[0]!.url).toBe(
      `https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=media&name=${r.id}.json`,
    );
    expect(JSON.parse(uploads[0]!.body)).toBeTypeOf('object');
    const notices = await h.db.select().from(schema.notifications);
    expect(notices).toMatchObject([{ userId: r.userId, kind: 'N04' }]);
  });

  it('without EXPORTS_BUCKET, queues the export, logs exports_not_configured and uploads nothing', async () => {
    const uploads = fakeGoogle();
    const api = adminApi({});
    const r = await overdueExport();

    const res = await retryAsSupport(api, r.id);

    expect(res.status).toBe(200);
    await vi.waitFor(
      () =>
        expect(h.logs.lines.some((l) => l.includes('"code":"exports_not_configured"'))).toBe(true),
      BUILD_WAIT,
    );
    expect(await statusOf(r.id)).toBe('queued');
    expect(uploads).toHaveLength(0);
  });
});
