import { listConfigVersions } from '@paisaroll/contracts/admin';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

const h = useAdminHarness();

/** Publishes the live config with Plus flipped, as a new admin, with `reason`. */
async function publish(reason: string) {
  const viewer = await h.addStaff('viewer');
  const cfg = (await h.adminCall('GET', '/admin/config', { as: viewer })).body;
  const admin = await h.addStaff('admin');
  const res = await h.adminCall('PUT', '/admin/config', {
    as: admin,
    body: {
      baseVersion: cfg.version,
      flags: { ...cfg.flags, plusEnabled: !cfg.flags.plusEnabled },
      values: { ...cfg.values },
      minSupportedAppVersion: { ...cfg.minSupportedAppVersion },
      reason,
    },
  });
  expect(res.status).toBe(200);
  return { admin, version: res.body.version as number };
}

async function versions(query = '') {
  const viewer = await h.addStaff('viewer');
  return h.adminCall('GET', `/admin/config/versions${query}`, { as: viewer });
}

describe('A-08 GET /admin/config/versions', () => {
  it('lists every version newest first, with who published it and why', async () => {
    const first = await publish('Turn on Plus for the pilot group, ticket 311');
    const second = await publish('Pilot ended, ticket 312');
    const res = await versions();
    expectContract(res, listConfigVersions, 200);
    expect(res.body.items.map((v: { version: number }) => v.version)).toEqual([3, 2, 1]);
    expect(res.body.items[0]).toMatchObject({
      version: second.version,
      publishedBy: second.admin.email,
      reason: 'Pilot ended, ticket 312',
    });
    expect(res.body.items[1]).toMatchObject({
      publishedBy: first.admin.email,
      reason: 'Turn on Plus for the pilot group, ticket 311',
    });
    expect(res.body.items[2]).toMatchObject({ version: 1, publishedBy: 'test' });
    expect(res.body.nextCursor).toBeNull();
  });

  it('pages by version with an opaque cursor', async () => {
    await publish('Turn on Plus for the pilot group, ticket 311');
    await publish('Pilot ended, ticket 312');
    const page1 = await versions('?limit=2');
    expectContract(page1, listConfigVersions, 200);
    expect(page1.body.items.map((v: { version: number }) => v.version)).toEqual([3, 2]);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    const page2 = await versions(`?limit=2&cursor=${page1.body.nextCursor}`);
    expectContract(page2, listConfigVersions, 200);
    expect(page2.body.items.map((v: { version: number }) => v.version)).toEqual([1]);
    expect(page2.body.nextCursor).toBeNull();
  });

  it('refuses a forged cursor and a limit past 100 with a 400', async () => {
    const forged = Buffer.from(JSON.stringify(['1; drop table app_config'])).toString('base64url');
    const bad = await versions(`?cursor=${forged}`);
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_request');
    expect((await versions('?limit=101')).status).toBe(400);
    expect((await versions('?limit=0')).status).toBe(400);
  });

  it('returns only the summary: no flags, values or app versions', async () => {
    const res = await versions();
    expect(Object.keys(res.body.items[0]).sort()).toEqual(
      ['publishedAt', 'publishedBy', 'reason', 'version'].sort(),
    );
  });

  it('is a read: it writes no audit row', async () => {
    await versions();
    expect(await h.auditRows()).toHaveLength(0);
  });
});
