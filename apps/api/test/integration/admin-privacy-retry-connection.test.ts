import { createDb, schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { buildExport } from '../../src/modules/privacy';
import { useAdminHarness } from '../support/admin-harness';
import { FakeExportStore } from '../support/export-store';
import { nextPhone } from './domain/helpers';

// The upload can take 30 seconds and admin-api has 2 database connections: one export must not keep
// one of them while Cloud Storage answers.
const store = new FakeExportStore();
const h = useAdminHarness({ exportStore: store });
beforeEach(() => store.objects.clear());
afterEach(() => vi.restoreAllMocks());

const HOUR = 3_600_000;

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
const statusOf = async (id: string) =>
  (
    await h.db
      .select({ status: schema.privacyRequests.status })
      .from(schema.privacyRequests)
      .where(eq(schema.privacyRequests.id, id))
  )[0]!.status;

/** Holds the next upload open: `started` resolves when it begins, `release` lets it finish. */
function holdUpload() {
  const upload = store.put.bind(store);
  let begin!: () => void;
  let release!: () => void;
  const started = new Promise<void>((resolve) => (begin = resolve));
  const held = new Promise<void>((resolve) => (release = resolve));
  const put = vi.spyOn(store, 'put').mockImplementationOnce(async (name, body) => {
    begin();
    await held;
    await upload(name, body);
  });
  return { started, release, put };
}

describe('building an export', () => {
  it('leaves the only connection free while the file uploads', async () => {
    const r = await overdueExport();
    const { db, pool } = createDb({
      connectionString: inject('databaseUrl'),
      max: 1,
      connectionTimeoutMillis: 1_000,
    });
    const { started, release } = holdUpload();
    const built = buildExport({ ...h.deps, db, exportStore: store, exportReadyNotice }, r.id);
    try {
      await started;
      // Times out, and fails the test, if the build still has it.
      expect((await pool.query('select 1 as ok')).rows).toEqual([{ ok: 1 }]);
      expect(pool.totalCount).toBe(1);
    } finally {
      release();
      expect(await built).toBe('built');
      await pool.end();
    }
    expect(await statusOf(r.id)).toBe('ready');
  });

  it('A-05 retry: no transaction stays open while the file uploads', async () => {
    const r = await overdueExport();
    const support = await h.addStaff('support');
    const { started, release } = holdUpload();
    try {
      const res = await h.adminCall('POST', `/admin/privacy/requests/${r.id}/retry`, {
        as: support,
        body: { reason: 'Ticket 6120: export not ready after 72 hours' },
      });
      expect(res.status).toBe(200);
      await started;
      const open = await h.pool.query(
        `select count(*)::int as n from pg_stat_activity
         where datname = current_database() and state like 'idle in transaction%'`,
      );
      expect(open.rows).toEqual([{ n: 0 }]);
      expect(await statusOf(r.id)).toBe('queued');
    } finally {
      release();
    }
    await vi.waitFor(async () => expect(await statusOf(r.id)).toBe('ready'));
  });

  it('is announced once when the hourly job finished the same export during the upload', async () => {
    const r = await overdueExport();
    const { started, release } = holdUpload();
    const notices: string[] = [];
    const deps = {
      ...h.deps,
      exportStore: store,
      exportReadyNotice: async (_user: string, id: string) => void notices.push(id),
    };
    const built = buildExport(deps, r.id);
    await started;
    // The job runs in a process of its own, so all it shares with this one is the database.
    const readyAt = new Date(h.clock.now().getTime() - 1_000);
    await h.db
      .update(schema.privacyRequests)
      .set({ status: 'ready', completedAt: readyAt, downloadObject: `${r.id}.json` })
      .where(eq(schema.privacyRequests.id, r.id));
    release();

    expect(await built).toBe('skipped');
    expect(notices).toEqual([]);
    expect(await h.auditRows('privacy.export_ready')).toEqual([]);
    const [row] = await h.db
      .select()
      .from(schema.privacyRequests)
      .where(eq(schema.privacyRequests.id, r.id));
    expect(row!.completedAt).toEqual(readyAt);
  });

  it('asked for twice in one process, uploads once', async () => {
    const r = await overdueExport();
    const { started, release, put } = holdUpload();
    const deps = { ...h.deps, exportStore: store, exportReadyNotice };
    const first = buildExport(deps, r.id);
    await started;
    expect(await buildExport(deps, r.id)).toBe('skipped');
    release();
    expect(await first).toBe('built');
    expect(put).toHaveBeenCalledTimes(1);
  });
});

async function exportReadyNotice() {}
