import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { runJob } from '../../src/jobs/run';
import { requestDeletion } from '../../src/modules/privacy';
import { TEST_ENV } from '../support/config';
import { useHarness } from '../support/harness';

const h = useHarness();

/**
 * Cloud Monitoring alerts on the third failed run of `privacy-requests` (retention.md §7.3), and
 * the exit code is all it sees. So a run that couldn't erase an account must not exit 0.
 */
describe('privacy-requests exit code', () => {
  // Set as Cloud Run gives them; the job runs on the real clock.
  beforeEach(() => {
    const db = new URL(inject('databaseUrl'));
    const env: Record<string, string> = {
      ...TEST_ENV,
      DB_HOST: db.hostname,
      DB_PORT: db.port,
      DB_NAME: db.pathname.slice(1),
      DB_USER: decodeURIComponent(db.username),
      DB_PASSWORD: decodeURIComponent(db.password),
      DB_SSL: 'disable',
      LOG_LEVEL: 'fatal',
    };
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    process.exitCode = undefined;
  });

  async function dueDeletion() {
    const me = await h.signIn('+919876543210');
    await requestDeletion(h.deps, me.user.id, 'under_18');
    await h.db
      .update(schema.privacyRequests)
      .set({ dueAt: new Date(Date.now() - 3_600_000) })
      .where(eq(schema.privacyRequests.userId, me.user.id));
    return me.user.id;
  }
  const status = async (id: string) =>
    (await h.db.select().from(schema.users).where(eq(schema.users.id, id)))[0]!.status;

  it('is 1 when an erasure failed, and 0 once a later run erases the account', async () => {
    const id = await dueDeletion();
    await h.pool.query(`
      create or replace function test_refuse() returns trigger language plpgsql as
        $$ begin raise exception 'refused'; end $$;
      create trigger test_refuse before update on users for each row
        execute function test_refuse();`);
    try {
      expect(await runJob('privacy-requests')).toBe(0); // the job itself finished
      expect(process.exitCode).toBe(1);
      expect(await status(id)).toBe('deletion_scheduled');
    } finally {
      await h.pool.query('drop trigger test_refuse on users');
    }

    process.exitCode = undefined;
    expect(await runJob('privacy-requests')).toBe(0);
    expect(process.exitCode ?? 0).toBe(0);
    expect(await status(id)).toBe('deleted');
  });
});
