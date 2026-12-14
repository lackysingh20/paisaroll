import { getAdminConfig, publishConfig, putContent } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

const h = useAdminHarness();
const REASON = 'Turn on Plus for the pilot group, ticket 311';

/** Waits until some query in this database is blocked on a row lock (bounded: about 5 s). */
async function waitForLockWait() {
  for (let i = 0; i < 250; i++) {
    const { rows } = await h.db.execute<{ n: number }>(
      sql`select count(*)::int as n from pg_stat_activity
          where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if (rows[0]!.n > 0) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('no query blocked on a lock');
}

interface Draft {
  baseVersion: number;
  flags: Record<string, boolean>;
  values: Record<string, string | number | boolean>;
  minSupportedAppVersion: { android: string; ios: string };
  reason: string;
}

describe('A-08 GET /admin/config', () => {
  it('returns the live config, even when no staff member published it', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/config', { as: viewer });
    expectContract(res, getAdminConfig, 200);
    expect(res.body).toMatchObject({
      version: 1,
      flags: { plusEnabled: false, partnerProductsEnabled: false },
      minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
      publishedBy: 'test',
    });
    expect(res.body.values['consent.terms_privacy.version']).toEqual(expect.any(String));
  });
});

describe('A-08 PUT /admin/config', () => {
  async function live() {
    const viewer = await h.addStaff('viewer');
    return (await h.adminCall('GET', '/admin/config', { as: viewer })).body;
  }

  /** The live config as a publish body, with `change` applied. */
  async function draft(change: (body: Draft) => void = () => {}) {
    const cfg = await live();
    const body: Draft = {
      baseVersion: cfg.version,
      flags: { ...cfg.flags },
      values: { ...cfg.values },
      minSupportedAppVersion: { ...cfg.minSupportedAppVersion },
      reason: REASON,
    };
    change(body);
    return body;
  }

  async function publish(body: unknown) {
    const admin = await h.addStaff('admin');
    return { admin, res: await h.adminCall('PUT', '/admin/config', { as: admin, body }) };
  }

  it('publishes the next version with who and why, and audits it once', async () => {
    const body = await draft((b) => {
      b.flags.plusEnabled = true;
      b.minSupportedAppVersion.android = '1.2.0';
    });
    const { admin, res } = await publish(body);
    expectContract(res, publishConfig, 200);
    expect(res.body).toEqual({
      version: 2,
      flags: { plusEnabled: true, partnerProductsEnabled: false },
      values: body.values,
      minSupportedAppVersion: { android: '1.2.0', ios: '1.0.0' },
      publishedAt: '2026-12-06T04:30:00.000Z',
      publishedBy: admin.email,
    });
    expect((await live()).version).toBe(2);

    const [row] = (await h.db.select().from(schema.appConfig)).filter((r) => r.version === 2);
    expect(row!.reason).toBe(REASON);
    const audits = await h.auditRows('config.publish');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorType: 'staff',
      actor: admin.id,
      targetUserId: null,
      reason: REASON,
    });
    expect(audits[0]!.details).toEqual({
      requestId: res.headers.get('x-request-id'),
      version: 2,
    });
  });

  it('refuses a publish against a version that is no longer live', async () => {
    const first = await draft((b) => (b.flags.plusEnabled = true));
    const second = await draft((b) => (b.flags.partnerProductsEnabled = true));
    expect((await publish(first)).res.status).toBe(200);
    const { res } = await publish(second);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('version_conflict');
    expect((await live()).flags).toEqual({ plusEnabled: true, partnerProductsEnabled: false });
    expect(await h.auditRows('config.publish')).toHaveLength(1);
  });

  it('turns a publish that loses the race for the next version into a conflict', async () => {
    const body = await draft((b) => (b.flags.plusEnabled = true));
    const admin = await h.addStaff('admin');
    const [v1] = await h.db.select().from(schema.appConfig);
    let pending: ReturnType<typeof h.adminCall> | undefined;
    // Another publish holds version 2, uncommitted. This one reads version 1 as live, blocks on the
    // key, and must answer 409 once the other commits (not 500, and not overwrite it).
    await h.db.transaction(async (tx) => {
      await tx.insert(schema.appConfig).values({ ...v1!, version: 2, reason: 'The other publish' });
      pending = h.adminCall('PUT', '/admin/config', { as: admin, body });
      await waitForLockWait();
    });
    const res = await pending!;
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('version_conflict');
    expect((await live()).flags.plusEnabled).toBe(false);
    expect(await h.auditRows('config.publish')).toHaveLength(0);
  });

  it.each([
    ['a consent notice version', (b: Draft) => (b.values['consent.marketing.version'] = '2.0')],
    ['the sync epoch', (b: Draft) => (b.values.sync_epoch = 2)],
  ])('refuses a change to %s (locked, open question 8)', async (_name, change) => {
    const { res } = await publish(await draft(change));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect((await live()).version).toBe(1);
    expect(await h.auditRows('config.publish')).toHaveLength(0);
  });

  it.each([
    ['adds a key', (b: Draft) => (b.flags.newThing = true)],
    ['removes a key', (b: Draft) => delete b.flags.plusEnabled],
    ['changes a type', (b: Draft) => (b.values['insight.max_per_week'] = '3')],
    ['has a bad app version', (b: Draft) => (b.minSupportedAppVersion.ios = '1.2')],
    ['changes nothing', () => {}],
  ])('refuses a publish that %s', async (_name, change) => {
    // An unlocked number value, so a type change isn't refused as a locked change first.
    const [v1] = await h.db.select().from(schema.appConfig);
    await h.db.insert(schema.appConfig).values({
      ...v1!,
      version: 2,
      values: { ...v1!.values, 'insight.max_per_week': 3 },
    });
    const { res } = await publish(await draft(change));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect((await live()).version).toBe(2);
    expect(await h.auditRows('config.publish')).toHaveLength(0);
  });
});

describe('A-09 PUT /admin/content/{key}', () => {
  const by = 'writer@paisaroll.com';
  async function seed() {
    await h.db.insert(schema.content).values([
      { key: 'faq.coins.cash', locale: 'en', version: 1, kind: 'faq', body: 'Old.', updatedBy: by },
      { key: 'faq.coins.cash', locale: 'en', version: 2, kind: 'faq', body: 'Now.', updatedBy: by },
      { key: 'faq.coins.cash', locale: 'hi', version: 1, kind: 'faq', body: 'अभी।', updatedBy: by },
      {
        key: 'consent.marketing',
        locale: 'en',
        version: 1,
        kind: 'legal',
        body: 'Notice text.',
        updatedBy: by,
      },
    ]);
  }

  async function save(key: string, body: Record<string, unknown>) {
    const admin = await h.addStaff('admin');
    const res = await h.adminCall('PUT', `/admin/content/${key}`, { as: admin, body });
    return { admin, res };
  }

  const versions = async (key: string, locale: 'en' | 'hi') =>
    (await h.db.select().from(schema.content))
      .filter((r) => r.key === key && r.locale === locale)
      .map((r) => r.version)
      .sort();

  it('saves the next version of one language and audits it once', async () => {
    await seed();
    const { admin, res } = await save('faq.coins.cash', {
      locale: 'en',
      kind: 'faq',
      body: 'Coins have no cash value.',
      baseVersion: 2,
    });
    expectContract(res, putContent, 200);
    expect(res.body).toEqual({
      key: 'faq.coins.cash',
      locale: 'en',
      kind: 'faq',
      body: 'Coins have no cash value.',
      version: 3,
      status: 'draft',
      updatedAt: '2026-12-06T04:30:00.000Z',
      updatedBy: admin.email,
      publishedAt: null,
      publishedBy: null,
      legalSignoffOn: null,
    });
    expect(await versions('faq.coins.cash', 'en')).toEqual([1, 2, 3]);
    expect(await versions('faq.coins.cash', 'hi')).toEqual([1]);

    const audits = await h.auditRows('content.save');
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actor: admin.id, targetUserId: null, reason: null });
    expect(audits[0]!.details).toEqual({
      requestId: res.headers.get('x-request-id'),
      key: 'faq.coins.cash',
      locale: 'en',
      version: 3,
    });
  });

  it('creates a new item at version 1 when there is no base version', async () => {
    const { res } = await save('faq.streaks.freeze', {
      locale: 'hi',
      kind: 'faq',
      body: 'फ़्रीज़ आपकी स्ट्रीक बचाता है।',
      baseVersion: null,
    });
    expectContract(res, putContent, 200);
    expect(res.body.version).toBe(1);
  });

  it.each([
    ['an older version', 1],
    ['a version that does not exist yet', 3],
    ['no version, for an item that exists', null],
  ])('refuses a save against %s', async (_name, baseVersion) => {
    await seed();
    const { res } = await save('faq.coins.cash', {
      locale: 'en',
      kind: 'faq',
      body: 'Coins have no cash value.',
      baseVersion,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('version_conflict');
    expect(await versions('faq.coins.cash', 'en')).toEqual([1, 2]);
    expect(await h.auditRows('content.save')).toHaveLength(0);
  });

  it('lets only one of two saves from the same version through', async () => {
    await seed();
    const body = { locale: 'en', kind: 'faq', baseVersion: 2 };
    const results = await Promise.all([
      save('faq.coins.cash', { ...body, body: 'First.' }),
      save('faq.coins.cash', { ...body, body: 'Second.' }),
    ]);
    expect(results.map((r) => r.res.status).sort()).toEqual([200, 409]);
    expect(await versions('faq.coins.cash', 'en')).toEqual([1, 2, 3]);
    expect(await h.auditRows('content.save')).toHaveLength(1);
  });

  it('refuses consent notice texts: they change only after legal approval (consents §5)', async () => {
    await seed();
    const { res } = await save('consent.marketing', {
      locale: 'en',
      kind: 'legal',
      body: 'New notice text.',
      baseVersion: 1,
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(await versions('consent.marketing', 'en')).toEqual([1]);
    expect(await h.auditRows('content.save')).toHaveLength(0);
  });

  it('refuses a change of kind for an existing item', async () => {
    await seed();
    const { res } = await save('faq.coins.cash', {
      locale: 'en',
      kind: 'insight',
      body: 'Coins have no cash value.',
      baseVersion: 2,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(await versions('faq.coins.cash', 'en')).toEqual([1, 2]);
  });
});
