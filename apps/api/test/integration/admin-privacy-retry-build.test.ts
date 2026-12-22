import { retryPrivacyRequest } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildJobDeps } from '../../src/core/deps';
import { runExports } from '../../src/modules/privacy/export-service';
import { useAdminHarness, type StaffIdentity } from '../support/admin-harness';
import { testJobsConfig } from '../support/config';
import { FakeExportStore } from '../support/export-store';
import { expectContract } from '../support/harness';
import { nextPhone } from './domain/helpers';

// A-05 retry builds the export at once (owner, 2026-12-22; conflict log 91).
const store = new FakeExportStore();
const h = useAdminHarness({ exportStore: store });
beforeEach(() => {
  store.objects.clear();
  store.failNextPut(0);
});

const HOUR = 3_600_000;
const REASON = 'Ticket 6120: export not ready after 72 hours';

/** A real user's export, one hour past its limit. */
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

async function stored(id: string) {
  const [row] = await h.db
    .select()
    .from(schema.privacyRequests)
    .where(eq(schema.privacyRequests.id, id));
  return row!;
}

const retry = (as: StaffIdentity, id: string) =>
  h.adminCall('POST', `/admin/privacy/requests/${id}/retry`, { as, body: { reason: REASON } });
const logged = (code: string) => h.logs.lines.filter((l) => JSON.stringify(l).includes(code));
const runHourlyJob = () =>
  runExports(
    buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      exportStore: store,
    }),
  );

describe('A-05 retry builds the export now', () => {
  it('answers `queued` as before, then builds the file and plans "Your data is ready"', async () => {
    const r = await overdueExport();
    const res = await retry(await h.addStaff('support'), r.id);

    expectContract(res, retryPrivacyRequest, 200);
    expect(res.body).toMatchObject({ id: r.id, status: 'queued', completedAt: null });
    await vi.waitFor(async () => {
      expect((await stored(r.id)).status).toBe('ready');
      expect(await h.db.select().from(schema.notifications)).toMatchObject([
        { userId: r.userId, kind: 'N04' },
      ]);
    });
    expect(store.file(r.id)).toBeDefined();
    expect(await h.auditRows('privacy.export_ready')).toHaveLength(1);
  });

  it('does not wait for the build', async () => {
    const r = await overdueExport();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const put = vi.spyOn(store, 'put').mockImplementationOnce(() => held);
    try {
      expect((await retry(await h.addStaff('support'), r.id)).status).toBe(200);
      await vi.waitFor(() => expect(put).toHaveBeenCalled());
      expect((await stored(r.id)).status).toBe('queued');
    } finally {
      release();
      put.mockRestore();
    }
    await vi.waitFor(async () => expect((await stored(r.id)).status).toBe('ready'));
  });

  it('leaves a failed build queued, logs it once, and the hourly job builds it', async () => {
    const r = await overdueExport();
    store.failNextPut();
    expect((await retry(await h.addStaff('support'), r.id)).status).toBe(200);

    await vi.waitFor(() => expect(logged('privacy_export_failed')).toHaveLength(1));
    expect(await stored(r.id)).toEqual(r);

    expect(await runHourlyJob()).toEqual({ built: 1, expired: 0, failed: 0 });
    expect((await stored(r.id)).status).toBe('ready');
    expect(logged('privacy_export_failed')).toHaveLength(1);
  });

  it("builds only the retried export; the hourly job still builds the others'", async () => {
    const r = await overdueExport();
    const other = await overdueExport();
    await retry(await h.addStaff('support'), r.id);
    await vi.waitFor(async () => expect((await stored(r.id)).status).toBe('ready'));
    expect((await stored(other.id)).status).toBe('queued');

    expect(await runHourlyJob()).toEqual({ built: 1, expired: 0, failed: 0 });
    expect((await stored(other.id)).status).toBe('ready');
  });

  it('a double click still audits one retry and builds one file', async () => {
    const r = await overdueExport();
    const put = vi.spyOn(store, 'put');
    const support = await h.addStaff('support');
    try {
      await Promise.all([retry(support, r.id), retry(support, r.id)]);
      await vi.waitFor(async () => expect((await stored(r.id)).status).toBe('ready'));
      expect(await h.auditRows('privacy_request.retry')).toHaveLength(1);
      expect(await h.auditRows('privacy.export_ready')).toHaveLength(1);
      expect(put).toHaveBeenCalledTimes(1);
    } finally {
      put.mockRestore();
    }
  });

  it('a refused retry builds nothing', async () => {
    const r = await overdueExport();
    await h.db
      .update(schema.privacyRequests)
      .set({ dueAt: new Date(h.clock.now().getTime() + HOUR) })
      .where(eq(schema.privacyRequests.id, r.id));
    const put = vi.spyOn(store, 'put');
    try {
      expect((await retry(await h.addStaff('support'), r.id)).status).toBe(409);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(put).not.toHaveBeenCalled();
    } finally {
      put.mockRestore();
    }
  });
});
