import {
  listContentVersions,
  publishContent,
  putContent,
  rollbackContent,
} from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { and, asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

const h = useAdminHarness();
const REASON = 'Copy review sign-off, ticket 512';
type As = { sub: string; email: string };

function save(as: As, key: string, body: string, baseVersion: number | null, kind = 'faq') {
  return h.adminCall('PUT', `/admin/content/${key}`, {
    as,
    body: { locale: 'en', kind, body, baseVersion },
  });
}

function publish(as: As, key: string, version: number, extra: Record<string, unknown> = {}) {
  return h.adminCall('POST', `/admin/content/${key}/publish`, {
    as,
    body: { locale: 'en', version, reason: REASON, ...extra },
  });
}

function rollback(as: As, key: string, toVersion: number) {
  return h.adminCall('POST', `/admin/content/${key}/rollback`, {
    as,
    body: { locale: 'en', toVersion, reason: REASON },
  });
}

async function versions(key: string) {
  const rows = await h.db
    .select()
    .from(schema.content)
    .where(and(eq(schema.content.key, key), eq(schema.content.locale, 'en')))
    .orderBy(asc(schema.content.version));
  return rows.map((r) => `${r.version}:${r.status}`);
}

describe('A-09 drafts (PRD §13.1: support edits drafts)', () => {
  it('lets support save a draft, which is not live until an admin publishes it', async () => {
    const support = await h.addStaff('support');
    const res = await save(support, 'faq.coins.cash', 'Coins have no cash value.', null);
    expectContract(res, putContent, 200);
    expect(res.body).toMatchObject({ version: 1, status: 'draft', publishedAt: null });
    expect((await publish(support, 'faq.coins.cash', 1)).status).toBe(403);
    expect(await versions('faq.coins.cash')).toEqual(['1:draft']);
  });
});

describe('A-09 POST /admin/content/{key}/publish', () => {
  it('publishes the latest draft and retires the version it replaces, with one audit row each', async () => {
    const admin = await h.addStaff('admin');
    await save(admin, 'faq.coins.cash', 'First text', null);
    expect((await publish(admin, 'faq.coins.cash', 1)).status).toBe(200);
    await save(admin, 'faq.coins.cash', 'Second text', 1);

    const res = await publish(admin, 'faq.coins.cash', 2);

    expectContract(res, publishContent, 200);
    expect(res.body).toMatchObject({
      key: 'faq.coins.cash',
      version: 2,
      body: 'Second text',
      status: 'published',
      publishedAt: h.clock.now().toISOString(),
      publishedBy: admin.email,
      legalSignoffOn: null,
    });
    expect(await versions('faq.coins.cash')).toEqual(['1:retired', '2:published']);
    const audit = await h.auditRows('content.publish');
    expect(audit).toHaveLength(2);
    expect(audit.at(-1)).toMatchObject({
      actor: admin.id,
      targetUserId: null,
      reason: REASON,
      details: {
        requestId: res.headers.get('x-request-id'),
        key: 'faq.coins.cash',
        locale: 'en',
        version: 2,
      },
    });
  });

  it('answers 409 for a version that is not the latest draft, and 404 for one that does not exist', async () => {
    const admin = await h.addStaff('admin');
    await save(admin, 'faq.a', 'One', null);
    await save(admin, 'faq.a', 'Two', 1);
    const older = await publish(admin, 'faq.a', 1);
    expect(older.status).toBe(409);
    expect(older.body.error.code).toBe('version_conflict');
    expect((await publish(admin, 'faq.a', 2)).status).toBe(200);
    expect((await publish(admin, 'faq.a', 2)).status).toBe(409);
    expect((await publish(admin, 'faq.a', 3)).status).toBe(404);
    expect((await publish(admin, 'faq.nothing', 1)).status).toBe(404);
    expect(await versions('faq.a')).toEqual(['1:draft', '2:published']);
    expect(await h.auditRows('content.publish')).toHaveLength(1);
  });

  it('needs the legal sign-off day for a disclaimer, and only for a disclaimer', async () => {
    const admin = await h.addStaff('admin');
    await save(admin, 'legal.not_adviser', 'Not a bank, NBFC or adviser.', null, 'legal');
    expect((await publish(admin, 'legal.not_adviser', 1)).status).toBe(400);
    const res = await publish(admin, 'legal.not_adviser', 1, { legalSignoffOn: '2026-12-04' });
    expectContract(res, publishContent, 200);
    expect(res.body.legalSignoffOn).toBe('2026-12-04');

    await save(admin, 'faq.b', 'FAQ text', null);
    expect((await publish(admin, 'faq.b', 1, { legalSignoffOn: '2026-12-04' })).status).toBe(400);
    expect(await versions('faq.b')).toEqual(['1:draft']);
  });

  it('never publishes or rolls back a consent notice (consents §5)', async () => {
    const admin = await h.addStaff('admin');
    await h.db.insert(schema.content).values({
      key: 'consent.marketing',
      locale: 'en',
      version: 1,
      kind: 'legal',
      body: 'Notice text',
      updatedBy: 'migration',
    });
    const res = await publish(admin, 'consent.marketing', 1, { legalSignoffOn: '2026-12-04' });
    expect(res.status).toBe(403);
    expect((await rollback(admin, 'consent.marketing', 1)).status).toBe(403);
    expect(await versions('consent.marketing')).toEqual(['1:draft']);
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('A-09 POST /admin/content/{key}/rollback', () => {
  it('republishes an older live version as a new version, with one audit row', async () => {
    const admin = await h.addStaff('admin');
    await save(admin, 'faq.c', 'Good text', null);
    await publish(admin, 'faq.c', 1);
    await save(admin, 'faq.c', 'Text with a mistake', 1);
    await publish(admin, 'faq.c', 2);

    const res = await rollback(admin, 'faq.c', 1);

    expectContract(res, rollbackContent, 200);
    expect(res.body).toMatchObject({
      version: 3,
      body: 'Good text',
      status: 'published',
      publishedBy: admin.email,
    });
    expect(await versions('faq.c')).toEqual(['1:retired', '2:retired', '3:published']);
    const audit = await h.auditRows('content.rollback');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actor: admin.id,
      reason: REASON,
      details: expect.objectContaining({ key: 'faq.c', version: 3, fromVersion: 1 }),
    });
  });

  it('only rolls back to a version that was live before (PROPOSED): 409 otherwise', async () => {
    const admin = await h.addStaff('admin');
    await save(admin, 'faq.d', 'One', null);
    await publish(admin, 'faq.d', 1);
    await save(admin, 'faq.d', 'Two, never published', 1);
    expect((await rollback(admin, 'faq.d', 1)).status).toBe(409);
    expect((await rollback(admin, 'faq.d', 2)).status).toBe(409);
    expect((await rollback(admin, 'faq.d', 9)).status).toBe(404);
    expect(await versions('faq.d')).toEqual(['1:published', '2:draft']);
    expect(await h.auditRows('content.rollback')).toHaveLength(0);
  });
});

describe('A-09 GET /admin/content/{key}/versions', () => {
  it('lists every version of one item newest first, paged, to a viewer', async () => {
    const admin = await h.addStaff('admin');
    const viewer = await h.addStaff('viewer');
    await save(admin, 'faq.e', 'One', null);
    await publish(admin, 'faq.e', 1);
    await save(admin, 'faq.e', 'Two', 1);

    const first = await h.adminCall('GET', '/admin/content/faq.e/versions?locale=en&limit=1', {
      as: viewer,
    });
    expectContract(first, listContentVersions, 200);
    expect(first.body.items.map((i: { version: number }) => i.version)).toEqual([2]);
    const second = await h.adminCall(
      'GET',
      `/admin/content/faq.e/versions?locale=en&limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`,
      { as: viewer },
    );
    expect(second.body.items.map((i: { version: number; status: string }) => i.status)).toEqual([
      'published',
    ]);
    expect(second.body.nextCursor).toBeNull();

    const none = await h.adminCall('GET', '/admin/content/faq.e/versions?locale=hi', {
      as: viewer,
    });
    expect(none.status).toBe(404);
  });
});
