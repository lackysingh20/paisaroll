import type { RouteConfig } from '@hono/zod-openapi';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { IAP_HEADER } from '../../src/admin/iap';
import { honoPath } from '../../src/core/router';
import { useAdminHarness } from '../support/admin-harness';
import { uuid } from '../support/harness';

const h = useAdminHarness();

const newStaff = (email = 'new.person@paisaroll.com') => ({
  email,
  role: 'viewer',
  reason: 'Joins the support rota, ticket 4410',
});

/** POST /admin/staff as a fresh admin, with raw headers and body: the browser's view. */
async function rawCreateStaff(headers: Record<string, string>, body: string) {
  const admin = await h.addStaff('admin');
  const res = await h.admin.request('/admin/staff', {
    method: 'POST',
    headers: { [IAP_HEADER]: h.iap.assertion(admin, h.nowSeconds()), ...headers },
    body,
  });
  return { status: res.status, text: await res.text() };
}

describe('admin-api refuses cross-site writes (CSRF; security.md §8)', () => {
  // IAP's sign-in cookie rides along on any request the browser makes to admin.paisaroll.com, so
  // a page elsewhere could send a "simple" request (no preflight) that IAP signs.
  it.each([
    ['text/plain', JSON.stringify(newStaff())],
    ['application/x-www-form-urlencoded', 'email=new.person%40paisaroll.com&role=viewer'],
    [
      'multipart/form-data; boundary=x',
      '--x\r\nContent-Disposition: form-data; name="a"\r\n\r\nb\r\n--x--',
    ],
  ])('refuses a %s body and changes nothing', async (type, body) => {
    const res = await rawCreateStaff({ 'content-type': type }, body);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(await h.auditRows('staff.create')).toHaveLength(0);
  });

  it('refuses a write the browser marks as cross-site (Sec-Fetch-Site), even as JSON', async () => {
    const res = await rawCreateStaff(
      { 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' },
      JSON.stringify(newStaff()),
    );
    expect(res.status).toBe(403);
    expect(JSON.parse(res.text).error.code).toBe('forbidden');
    expect(await h.auditRows('staff.create')).toHaveLength(0);
  });

  it('refuses a write the browser marks as same-site but not same-origin', async () => {
    const res = await rawCreateStaff(
      { 'content-type': 'application/json', 'sec-fetch-site': 'same-site' },
      JSON.stringify(newStaff()),
    );
    expect(res.status).toBe(403);
  });

  it('refuses a write whose Origin is another site', async () => {
    const res = await rawCreateStaff(
      { 'content-type': 'application/json', origin: 'https://evil.example' },
      JSON.stringify(newStaff()),
    );
    expect(res.status).toBe(403);
    expect(await h.auditRows('staff.create')).toHaveLength(0);
  });

  it("accepts the console's own same-origin write", async () => {
    const res = await rawCreateStaff(
      {
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        origin: 'http://localhost',
        host: 'localhost',
      },
      JSON.stringify(newStaff()),
    );
    expect(res.status).toBe(201);
    expect(await h.auditRows('staff.create')).toHaveLength(1);
  });

  it('still serves a cross-site read (the console opens no data in another site)', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', '/admin/me', {
      as: viewer,
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(res.status).toBe(200);
  });
});

describe('admin-api input checks (security.md §8: strict objects)', () => {
  it('refuses a body with a key the contract does not have, and changes nothing', async () => {
    const admin = await h.addStaff('admin');
    const res = await h.adminCall('POST', '/admin/staff', {
      as: admin,
      body: { ...newStaff(), active: false },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(await h.auditRows('staff.create')).toHaveLength(0);
  });

  it('refuses an unknown key nested inside a body, and publishes nothing', async () => {
    const viewer = await h.addStaff('viewer');
    const cfg = (await h.adminCall('GET', '/admin/config', { as: viewer })).body;
    const admin = await h.addStaff('admin');
    const res = await h.adminCall('PUT', '/admin/config', {
      as: admin,
      body: {
        baseVersion: cfg.version,
        flags: { ...cfg.flags, plusEnabled: !cfg.flags.plusEnabled },
        values: { ...cfg.values },
        minSupportedAppVersion: { ...cfg.minSupportedAppVersion, web: '1.0.0' },
        reason: 'Turn on Plus for the pilot group, ticket 311',
      },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(await h.auditRows('config.publish')).toHaveLength(0);
  });

  it('accepts the largest body the contract allows (a 5,000-character content draft)', async () => {
    const support = await h.addStaff('support');
    const res = await h.adminCall('PUT', '/admin/content/faq.sample', {
      as: support,
      body: { locale: 'en', kind: 'faq', body: 'ऋ'.repeat(5000), baseVersion: null },
    });
    expect(res.status).toBe(200);
  });
});

describe('A-10 CSV export never hands a spreadsheet a formula (OWASP CSV injection)', () => {
  it.each(['=', '+', '-', '@', '\t', '\r'])(
    'neutralises a reason that starts with %j',
    async (lead) => {
      await h.db.insert(schema.auditLog).values({
        at: new Date('2026-12-01T04:00:00Z'),
        actorType: 'staff',
        actor: uuid(),
        action: 'user.reveal',
        targetUserId: uuid(),
        reason: `${lead}cmd|' /C calc'!A0`,
      });
      const admin = await h.addStaff('admin');
      const res = await h.adminCall('GET', '/admin/audit/export?action=user.reveal', { as: admin });
      expect(res.status).toBe(200);
      const row = (res.body as string).split('\r\n')[1]!;
      const reason = row.slice(row.lastIndexOf(',') + 1).replace(/^"/, '');
      expect(reason.startsWith(`'${lead}`)).toBe(true);
    },
  );
});

describe('every admin list caps its page size (contract Paging: 1–100)', () => {
  const lists = (adminRoutes as readonly RouteConfig[]).filter((r) => {
    const query = r.request?.query as { shape?: Record<string, unknown> } | undefined;
    return r.method === 'get' && query?.shape && 'limit' in query.shape;
  });

  it('has the lists this check is about', () => {
    expect(lists.length).toBeGreaterThanOrEqual(9);
  });

  it.each(lists.map((r) => [r.operationId!, r.path] as const))(
    '%s refuses limit=101 and limit=0',
    async (_op, path) => {
      const admin = await h.addStaff('admin');
      const url = honoPath(path).replace(':id', uuid()).replace(':key', 'faq.sample');
      const sep = url.includes('?') ? '&' : '?';
      const extra = path === '/admin/content/{key}/versions' ? '&locale=en' : '';
      for (const limit of [101, 0]) {
        const res = await h.adminCall('GET', `${url}${sep}limit=${limit}${extra}`, { as: admin });
        expect(res.status, `limit=${limit}`).toBe(400);
      }
    },
  );
});
