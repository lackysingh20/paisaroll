import { schema } from '@paisaroll/db';
import { describe, expect, it, vi } from 'vitest';
import { buildJobDeps } from '../../src/core/deps';
import { eraseWithdrawnAnalytics } from '../../src/modules/privacy';
import { testJobsConfig } from '../support/config';
import { DOC_VERSION, useHarness } from '../support/harness';
import { newUser, type User } from './domain/helpers';

// consents.md §7 (orchestrator, 2026-12-24): withdrawing the analytics consent also deletes the
// member's PostHog person and events, by a job, with the E38 eraser. Account erasure alone was
// covered (privacy-erasure-analytics.test.ts).
const h = useHarness();

function jobDeps(analyticsEraser?: ((userId: string) => Promise<void>) | null) {
  return buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    ...(analyticsEraser !== undefined ? { analyticsEraser } : {}),
  });
}

async function setAnalytics(u: User, status: 'granted' | 'withdrawn') {
  h.clock.advance(1_000);
  const res = await u.as('PUT', '/consents/analytics', { status, documentVersion: DOC_VERSION });
  expect(res.status).toBe(200);
}

describe('analytics withdrawal deletes the member in PostHog (consents.md §7)', () => {
  it('erases once per withdrawal, by user ID, and records it without data', async () => {
    const u = await newUser(h);
    const other = await newUser(h);
    await setAnalytics(u, 'granted');
    await setAnalytics(u, 'withdrawn');
    await setAnalytics(other, 'granted');
    const eraser = vi.fn(async (_id: string) => {});

    expect(await eraseWithdrawnAnalytics(jobDeps(eraser))).toEqual({ erased: 1, failed: 0 });
    expect(eraser.mock.calls).toEqual([[u.id]]);
    // Done once: the next run has nothing to do.
    expect(await eraseWithdrawnAnalytics(jobDeps(eraser))).toEqual({ erased: 0, failed: 0 });
    expect(eraser).toHaveBeenCalledTimes(1);
    const audit = await h.db.select().from(schema.auditLog);
    expect(audit).toEqual([
      expect.objectContaining({
        actorType: 'system',
        actor: 'jobs',
        action: 'analytics.erased',
        targetUserId: u.id,
      }),
    ]);

    // Granted again, then withdrawn again: a new withdrawal, erased again.
    await setAnalytics(u, 'granted');
    expect(await eraseWithdrawnAnalytics(jobDeps(eraser))).toEqual({ erased: 0, failed: 0 });
    await setAnalytics(u, 'withdrawn');
    expect(await eraseWithdrawnAnalytics(jobDeps(eraser))).toEqual({ erased: 1, failed: 0 });
    expect(eraser).toHaveBeenCalledTimes(2);
  });

  it('retries a failed call on the next run, and waits while PostHog is not configured', async () => {
    const u = await newUser(h);
    await setAnalytics(u, 'withdrawn');
    expect(await eraseWithdrawnAnalytics(jobDeps(null))).toEqual({ erased: 0, failed: 0 });

    const failing = vi.fn(async () => {
      throw new Error('posthog: status 503');
    });
    expect(await eraseWithdrawnAnalytics(jobDeps(failing))).toEqual({ erased: 0, failed: 1 });
    const eraser = vi.fn(async (_id: string) => {});
    expect(await eraseWithdrawnAnalytics(jobDeps(eraser))).toEqual({ erased: 1, failed: 0 });
    expect(eraser.mock.calls).toEqual([[u.id]]);
  });
});
