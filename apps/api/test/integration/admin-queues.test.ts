import { listAudit, listContent, listPrivacyRequests } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const HOUR = 3_600_000;
const at = (offsetMs: number) => new Date(Date.parse('2026-12-06T04:30:00.000Z') + offsetMs);

/** Follows `nextCursor` to the end and returns every item, checking each page's contract. */
async function allPages(
  path: string,
  staff: { sub: string; email: string },
  route: Parameters<typeof expectContract>[1],
  limit = 1,
) {
  const items: Record<string, unknown>[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await h.adminCall(
      'GET',
      `${path}${sep}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      { as: staff },
    );
    expectContract(res, route, 200);
    items.push(...res.body.items);
    cursor = res.body.nextCursor;
    if (!cursor) return items;
  }
  throw new Error('paging did not end');
}

describe('A-05 GET /admin/privacy/requests', () => {
  async function seed() {
    const user = uuid();
    const rows = await h.db
      .insert(schema.privacyRequests)
      .values([
        { userId: user, kind: 'export', status: 'queued', dueAt: at(70 * HOUR) },
        { userId: user, kind: 'export', status: 'processing', dueAt: at(-3 * HOUR) },
        { userId: user, kind: 'delete', status: 'scheduled', dueAt: at(28 * 24 * HOUR) },
        { userId: user, kind: 'export', status: 'ready', dueAt: at(-30 * HOUR) },
        { userId: user, kind: 'delete', status: 'completed', dueAt: at(-40 * 24 * HOUR) },
      ])
      .returning({ id: schema.privacyRequests.id, status: schema.privacyRequests.status });
    const id = (status: string) => rows.find((r) => r.status === status)!.id;
    return { user, id };
  }

  it('lists open requests, oldest due first, by default (PROPOSED)', async () => {
    const { user, id } = await seed();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/privacy/requests', { as: viewer });
    expectContract(res, listPrivacyRequests, 200);
    expect(res.body.items.map((r: { id: string }) => r.id)).toEqual([
      id('processing'),
      id('queued'),
      id('scheduled'),
    ]);
    expect(res.body.items[0]).toEqual({
      id: id('processing'),
      userId: user,
      kind: 'export',
      status: 'processing',
      requestedAt: expect.any(String),
      dueBy: at(-3 * HOUR).toISOString(),
      completedAt: null,
      downloadExpiresAt: null,
    });
    expect(res.body.nextCursor).toBeNull();
  });

  it('filters by kind and reaches finished requests through status', async () => {
    const { id } = await seed();
    const viewer = await h.addStaff('viewer');
    const deletes = await h.adminCall('GET', '/admin/privacy/requests?kind=delete', { as: viewer });
    expect(deletes.body.items.map((r: { id: string }) => r.id)).toEqual([id('scheduled')]);
    const done = await h.adminCall('GET', '/admin/privacy/requests?status=completed', {
      as: viewer,
    });
    expect(done.body.items.map((r: { id: string }) => r.id)).toEqual([id('completed')]);
  });

  it('refuses a status that does not exist', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/privacy/requests?status=failed', { as: viewer });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('pages with an opaque cursor, without repeats or gaps', async () => {
    const { id } = await seed();
    const viewer = await h.addStaff('viewer');
    const items = await allPages('/admin/privacy/requests', viewer, listPrivacyRequests);
    expect(items.map((r) => r.id)).toEqual([id('processing'), id('queued'), id('scheduled')]);
  });

  it('refuses a cursor it did not issue', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/privacy/requests?cursor=not-a-cursor', {
      as: viewer,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });
});

describe('A-10 GET /admin/audit', () => {
  async function seed() {
    const staffA = await h.addStaff('support');
    const staffB = await h.addStaff('admin');
    const target = uuid();
    const rows = await h.db
      .insert(schema.auditLog)
      .values([
        {
          at: at(-3 * HOUR),
          actorType: 'staff',
          actor: staffA.id,
          action: 'user.reveal',
          targetUserId: target,
          reason: 'Support ticket 1: cannot sign in',
          details: { requestId: 'r1' },
        },
        {
          at: at(-2 * HOUR),
          actorType: 'staff',
          actor: staffB.id,
          action: 'user.otp.unlock',
          targetUserId: uuid(),
          reason: 'Support ticket 2: locked out',
          details: { requestId: 'r2' },
        },
        {
          at: at(-1 * HOUR),
          actorType: 'system',
          actor: 'jobs',
          action: 'privacy.export.ready',
          targetUserId: target,
          reason: null,
          details: null,
        },
      ])
      .returning({ id: schema.auditLog.id, action: schema.auditLog.action });
    const id = (action: string) => rows.find((r) => r.action === action)!.id;
    return { staffA, staffB, target, id };
  }

  it('lists entries newest first, without details', async () => {
    const { staffA, target, id } = await seed();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/audit', { as: viewer });
    expectContract(res, listAudit, 200);
    const mine = res.body.items.filter((e: { id: string }) =>
      [id('user.reveal'), id('user.otp.unlock'), id('privacy.export.ready')].includes(e.id),
    );
    expect(mine.map((e: { action: string }) => e.action)).toEqual([
      'privacy.export.ready',
      'user.otp.unlock',
      'user.reveal',
    ]);
    expect(mine[2]).toEqual({
      id: id('user.reveal'),
      at: at(-3 * HOUR).toISOString(),
      actorType: 'staff',
      actor: staffA.id,
      action: 'user.reveal',
      targetUserId: target,
      reason: 'Support ticket 1: cannot sign in',
    });
  });

  it('filters by target user and by staff member', async () => {
    const { staffB, target, id } = await seed();
    const viewer = await h.addStaff('viewer');
    const byUser = await h.adminCall('GET', `/admin/audit?targetUserId=${target}`, { as: viewer });
    expect(byUser.body.items.map((e: { id: string }) => e.id)).toEqual([
      id('privacy.export.ready'),
      id('user.reveal'),
    ]);
    const byStaff = await h.adminCall('GET', `/admin/audit?actor=${staffB.id}`, { as: viewer });
    expect(byStaff.body.items.map((e: { id: string }) => e.id)).toEqual([id('user.otp.unlock')]);
  });

  it('pages newest first across a cursor', async () => {
    const { target, id } = await seed();
    const viewer = await h.addStaff('viewer');
    const items = await allPages(`/admin/audit?targetUserId=${target}`, viewer, listAudit);
    expect(items.map((e) => e.id)).toEqual([id('privacy.export.ready'), id('user.reveal')]);
  });

  it('is not itself audited (only writes and reveals are; open question 5)', async () => {
    const viewer = await h.addStaff('viewer');
    const before = (await h.auditRows()).length;
    await h.adminCall('GET', '/admin/audit', { as: viewer });
    expect(await h.auditRows()).toHaveLength(before);
  });
});

describe('A-09 GET /admin/content', () => {
  async function seed() {
    const by = 'admin@paisaroll.com';
    await h.db.insert(schema.content).values([
      {
        key: 'faq.coins.cash',
        locale: 'en',
        version: 1,
        kind: 'faq',
        body: 'Old answer.',
        updatedBy: by,
      },
      {
        key: 'faq.coins.cash',
        locale: 'en',
        version: 2,
        kind: 'faq',
        body: 'Coins have no cash value.',
        updatedBy: by,
      },
      {
        key: 'faq.coins.cash',
        locale: 'hi',
        version: 1,
        kind: 'faq',
        body: 'सिक्कों का कोई नकद मूल्य नहीं है।',
        updatedBy: by,
      },
      {
        key: 'legal.not_adviser',
        locale: 'en',
        version: 1,
        kind: 'legal',
        body: 'Not a bank, NBFC or SEBI-registered adviser.',
        updatedBy: by,
      },
    ]);
  }

  it('lists the latest version of each key and language', async () => {
    await seed();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/content', { as: viewer });
    expectContract(res, listContent, 200);
    expect(
      res.body.items.map((c: { key: string; locale: string; version: number }) => [
        c.key,
        c.locale,
        c.version,
      ]),
    ).toEqual([
      ['faq.coins.cash', 'en', 2],
      ['faq.coins.cash', 'hi', 1],
      ['legal.not_adviser', 'en', 1],
    ]);
    expect(res.body.items[0]).toEqual({
      key: 'faq.coins.cash',
      locale: 'en',
      kind: 'faq',
      body: 'Coins have no cash value.',
      version: 2,
      status: 'draft',
      updatedAt: expect.any(String),
      updatedBy: 'admin@paisaroll.com',
      publishedAt: null,
      publishedBy: null,
      legalSignoffOn: null,
    });
  });

  it('filters by kind', async () => {
    await seed();
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/content?kind=legal', { as: viewer });
    expect(res.body.items.map((c: { key: string }) => c.key)).toEqual(['legal.not_adviser']);
  });

  it('pages through key and language without repeats', async () => {
    await seed();
    const viewer = await h.addStaff('viewer');
    const items = await allPages('/admin/content', viewer, listContent);
    expect(items.map((c) => `${c.key}/${c.locale}`)).toEqual([
      'faq.coins.cash/en',
      'faq.coins.cash/hi',
      'legal.not_adviser/en',
    ]);
  });
});
