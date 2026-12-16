import { getTrackerSummary as trackerSummaryRoute } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { seedLoadUsers } from '../../src/modules/loadtest/seed';
import { expectContract, useHarness } from '../support/harness';

// Synthetic users for the staging load test (testing.md §2.5; WS9 load/README.md).
const h = useHarness();

describe('load-test seed', () => {
  it('creates set-up users whose access tokens work', async () => {
    const seeded = await seedLoadUsers(h.deps, 3);
    expect(seeded).toHaveLength(3);
    for (const s of seeded) {
      const res = await h.call('GET', '/tracker/summary', { token: s.accessToken });
      expectContract(res, trackerSummaryRoute, 200);
    }
    const consents = await h.db.select().from(schema.consents);
    expect(consents).toHaveLength(6);
    expect(new Set(consents.map((c) => c.actor))).toEqual(new Set(['system']));
  });

  it('reuses the same users when run again, with new sessions', async () => {
    const first = await seedLoadUsers(h.deps, 2);
    const second = await seedLoadUsers(h.deps, 2);
    expect(await h.db.select().from(schema.users)).toHaveLength(2);
    expect(second[0]!.accessToken).not.toBe(first[0]!.accessToken);
    const res = await h.call('GET', '/tracker/summary', { token: second[1]!.accessToken });
    expect(res.status).toBe(200);
  });

  it('logs no token', async () => {
    const [s] = await seedLoadUsers(h.deps, 1);
    const logs = h.logs.lines.join('\n');
    expect(logs).not.toContain(s!.accessToken);
    expect(logs).not.toContain(s!.refreshToken);
  });
});
