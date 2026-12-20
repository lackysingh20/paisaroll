import {
  CONFIG_KEY_SPECS,
  getConfigSchema,
  listConfigKeyHistory,
  publishConfig,
} from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

const h = useAdminHarness();
const REASON = 'Turn on Plus for the pilot group, ticket 311';

async function live() {
  const viewer = await h.addStaff('viewer');
  return (await h.adminCall('GET', '/admin/config', { as: viewer })).body;
}

/** Publishes the live config with `change` applied, as a new admin. */
async function publish(
  change: (b: { flags: Record<string, boolean>; values: Record<string, unknown> }) => void,
  reason = REASON,
) {
  const cfg = await live();
  const body = {
    baseVersion: cfg.version,
    flags: { ...cfg.flags },
    values: { ...cfg.values },
    minSupportedAppVersion: { ...cfg.minSupportedAppVersion },
    reason,
  };
  change(body);
  const admin = await h.addStaff('admin');
  return { admin, res: await h.adminCall('PUT', '/admin/config', { as: admin, body }) };
}

async function history(key: string, query = '') {
  const viewer = await h.addStaff('viewer');
  return h.adminCall('GET', `/admin/config/keys/${key}/history${query}`, { as: viewer });
}

describe('A-08 GET /admin/config/schema', () => {
  it('serves every key spec, and every live key has one', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/config/schema', { as: viewer });
    expectContract(res, getConfigSchema, 200);
    expect(res.body.keys).toEqual(CONFIG_KEY_SPECS);
    const cfg = await live();
    const specced = new Set(res.body.keys.map((k: { key: string }) => k.key));
    for (const key of [...Object.keys(cfg.flags), ...Object.keys(cfg.values)]) {
      expect(specced.has(key), key).toBe(true);
    }
  });

  it('marks the consent versions and the sync epoch as locked, with no edit role', async () => {
    const locked = CONFIG_KEY_SPECS.filter((k) => k.locked);
    expect(locked.map((k) => k.key)).toContain('sync_epoch');
    expect(locked.every((k) => k.editRole === null)).toBe(true);
    expect(CONFIG_KEY_SPECS.filter((k) => !k.locked).every((k) => k.editRole === 'admin')).toBe(
      true,
    );
  });
});

describe('A-08 publish checks each changed key against its spec', () => {
  it('refuses a change to a key that has no spec', async () => {
    const [v1] = await h.db.select().from(schema.appConfig);
    await h.db
      .insert(schema.appConfig)
      .values({ ...v1!, version: 2, values: { ...v1!.values, 'insight.max_per_week': 3 } });
    const { res } = await publish((b) => (b.values['insight.max_per_week'] = 4));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('writes one config.key.change audit row per changed key, with old and new values', async () => {
    const { admin, res } = await publish((b) => {
      b.flags.plusEnabled = true;
      b.flags.partnerProductsEnabled = true;
    });
    expectContract(res, publishConfig, 200);
    const rows = await h.auditRows('config.key.change');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({ actorType: 'staff', actor: admin.id, reason: REASON });
    }
    expect(rows.map((r) => r.details).sort((a, b) => String(a!.key).localeCompare(String(b!.key))))
      .toEqual([
        {
          requestId: res.headers.get('x-request-id'),
          key: 'partnerProductsEnabled',
          from: false,
          to: true,
          version: 2,
        },
        {
          requestId: res.headers.get('x-request-id'),
          key: 'plusEnabled',
          from: false,
          to: true,
          version: 2,
        },
      ]);
    expect(await h.auditRows('config.publish')).toHaveLength(1);
  });

  it('writes no key rows when only the oldest app version changes', async () => {
    const cfg = await live();
    const admin = await h.addStaff('admin');
    const res = await h.adminCall('PUT', '/admin/config', {
      as: admin,
      body: {
        baseVersion: cfg.version,
        flags: cfg.flags,
        values: cfg.values,
        minSupportedAppVersion: { android: '1.3.0', ios: '1.0.0' },
        reason: REASON,
      },
    });
    expect(res.status).toBe(200);
    expect(await h.auditRows('config.key.change')).toHaveLength(0);
  });
});

describe('A-08 GET /admin/config/keys/{key}/history', () => {
  it('lists who changed the key, when, and old → new, newest first, with paging', async () => {
    const first = await publish((b) => (b.flags.plusEnabled = true));
    h.clock.advance(60_000);
    const second = await publish(
      (b) => (b.flags.plusEnabled = false),
      'Pilot over, Plus off again, ticket 312',
    );
    await publish((b) => (b.flags.partnerProductsEnabled = true));

    const res = await history('plusEnabled');
    expectContract(res, listConfigKeyHistory, 200);
    expect(res.body).toEqual({
      items: [
        {
          version: 3,
          at: second.res.body.publishedAt,
          by: second.admin.email,
          from: true,
          to: false,
          reason: 'Pilot over, Plus off again, ticket 312',
        },
        {
          version: 2,
          at: first.res.body.publishedAt,
          by: first.admin.email,
          from: false,
          to: true,
          reason: REASON,
        },
      ],
      nextCursor: null,
    });

    const page1 = await history('plusEnabled', '?limit=1');
    expect(page1.body.items.map((i: { version: number }) => i.version)).toEqual([3]);
    const page2 = await history('plusEnabled', `?limit=1&cursor=${page1.body.nextCursor}`);
    expect(page2.body).toEqual({ items: [expect.objectContaining({ version: 2 })], nextCursor: null });
  });

  it('is empty for a key never changed, 404 for a key with no spec, 400 for a bad key or cursor', async () => {
    const empty = await history('sync_epoch');
    expectContract(empty, listConfigKeyHistory, 200);
    expect(empty.body).toEqual({ items: [], nextCursor: null });
    expectContract(await history('consent.marketing.version'), listConfigKeyHistory, 200);

    expectContract(await history('no.such.key'), listConfigKeyHistory, 404);
    expect((await history('bad%20key')).status).toBe(400);
    expect((await history('plusEnabled', '?cursor=bm9wZQ')).status).toBe(400);
  });

  it('is not audited', async () => {
    await history('plusEnabled');
    expect(await h.auditRows()).toHaveLength(0);
  });
});
