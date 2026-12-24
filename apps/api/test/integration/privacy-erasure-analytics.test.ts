import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { buildJobDeps } from '../../src/core/deps';
import { cancelDeletion, eraseDueAccounts, requestDeletion } from '../../src/modules/privacy';
import { testJobsConfig } from '../support/config';
import { useHarness } from '../support/harness';

// E38 (owner, conflict log 107): erasure also deletes the member's analytics in PostHog.
const h = useHarness();
const DUE = new Date('2027-01-04T18:30:00.000Z');

function jobDeps(analyticsEraser?: ((userId: string) => Promise<void>) | null) {
  return buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    ...(analyticsEraser !== undefined ? { analyticsEraser } : {}),
  });
}

async function dueAccount() {
  const me = await h.signIn('+919876543210');
  await requestDeletion(h.deps, me.user.id, 'under_18');
  h.clock.set(DUE.toISOString());
  return me.user.id as string;
}

const status = async (id: string) =>
  (await h.db.select().from(schema.users).where(eq(schema.users.id, id)))[0]!.status;

describe('erasure deletes the member in PostHog (E38)', () => {
  it('asks PostHog to delete the member, by user ID, when the account is erased', async () => {
    const id = await dueAccount();
    const eraser = vi.fn(async () => {});
    expect(await eraseDueAccounts(jobDeps(eraser))).toEqual({ erased: 1, failed: 0 });
    expect(eraser).toHaveBeenCalledExactlyOnceWith(id);
    expect(await status(id)).toBe('deleted');
  });

  it('erases nothing when PostHog fails, and erases on the next run', async () => {
    const id = await dueAccount();
    const failing = vi.fn(async () => {
      throw new Error('posthog: status 500');
    });
    expect(await eraseDueAccounts(jobDeps(failing))).toEqual({ erased: 0, failed: 1 });
    expect(await status(id)).toBe('deletion_scheduled');
    expect(h.logs.lines.some((l) => l.includes('"code":"privacy_deletion_failed"'))).toBe(true);

    const eraser = vi.fn(async () => {});
    expect(await eraseDueAccounts(jobDeps(eraser))).toEqual({ erased: 1, failed: 0 });
    expect(await status(id)).toBe('deleted');
  });

  it('leaves PostHog alone for an account whose deletion was cancelled', async () => {
    const me = await h.signIn('+919876543210');
    await requestDeletion(h.deps, me.user.id, 'under_18');
    await cancelDeletion(h.deps, me.user.id, null);
    h.clock.set(DUE.toISOString());
    const eraser = vi.fn(async () => {});
    expect(await eraseDueAccounts(jobDeps(eraser))).toEqual({ erased: 0, failed: 0 });
    expect(eraser).not.toHaveBeenCalled();
  });

  it('erases as before when PostHog is not configured', async () => {
    const id = await dueAccount();
    const deps = jobDeps();
    expect(deps.analyticsEraser).toBeNull();
    expect(await eraseDueAccounts(deps)).toEqual({ erased: 1, failed: 0 });
    expect(await status(id)).toBe('deleted');
  });
});
