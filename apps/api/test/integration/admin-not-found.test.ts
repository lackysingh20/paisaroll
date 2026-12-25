import { adminRoutes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';

import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';

/**
 * Every console route that declares a 404, asked for something that isn't there by staff who may use
 * it: 404 `not_found`, and nothing written. A new one fails until it has a line here. The member
 * routes' are in error-shape.test.ts, and both apps' 401 and 403 in authz-matrix.test.ts.
 */
const h = useAdminHarness();
const reason = 'Ticket 7001: the member asked for it';
const NOBODY = randomUUID();
const user = `/admin/users/${NOBODY}`;
const request = `/admin/privacy/requests/${NOBODY}`;

const CASES: Record<string, [path: string, body?: unknown]> = {
  'GET /admin/users/{id}': [user],
  'GET /admin/users/{id}/tracker': [`${user}/tracker`],
  'GET /admin/users/{id}/coins': [`${user}/coins`],
  'GET /admin/users/{id}/referrals': [`${user}/referrals`],
  'GET /admin/users/{id}/notifications': [`${user}/notifications`],
  'POST /admin/users/{id}/reveal': [`${user}/reveal`, { reason }],
  'POST /admin/users/{id}/sessions/revoke': [`${user}/sessions/revoke`, { reason }],
  'POST /admin/users/{id}/otp/unlock': [`${user}/otp/unlock`, { reason }],
  'POST /admin/users/{id}/consents/{type}/withdraw': [
    `${user}/consents/marketing/withdraw`,
    { reason, ticketRef: '7001' },
  ],
  'POST /admin/privacy/requests/{id}/retry': [`${request}/retry`, { reason }],
  'GET /admin/privacy/requests/{id}/notes': [`${request}/notes`],
  'POST /admin/privacy/requests/{id}/notes': [`${request}/notes`, { note: 'Called back' }],
  'POST /admin/coins/adjust': [
    '/admin/coins/adjust',
    { userId: NOBODY, coins: 10, reasonCode: 'goodwill', reason },
  ],
  'POST /admin/referrals/{id}/decision': [
    `/admin/referrals/${NOBODY}/decision`,
    { decision: 'approve', reason },
  ],
  'GET /admin/config/keys/{key}/history': ['/admin/config/keys/no.such_key/history'],
  'POST /admin/content/{key}/publish': [
    '/admin/content/faq.no_such/publish',
    { locale: 'en', version: 1, reason },
  ],
  'POST /admin/content/{key}/rollback': [
    '/admin/content/faq.no_such/rollback',
    { locale: 'en', toVersion: 1, reason },
  ],
  'GET /admin/content/{key}/versions': ['/admin/content/faq.no_such/versions?locale=en'],
  'PATCH /admin/staff/{id}': [`/admin/staff/${NOBODY}`, { role: 'viewer', reason }],
};

it('has a case for every console route that declares a 404', () => {
  const declared = adminRoutes
    .filter((r) => '404' in r.responses)
    .map((r) => `${r.method.toUpperCase()} ${r.path}`);
  expect(Object.keys(CASES).sort()).toEqual(declared.sort());
});

it.each(Object.entries(CASES))('%s', async (key, [path, body]) => {
  const as = await h.addStaff('admin');
  const res = await h.adminCall(key.split(' ')[0]!, path, {
    as,
    ...(body ? { body, headers: { 'idempotency-key': randomUUID() } } : {}),
  });
  expect([res.status, res.body?.error?.code]).toEqual([404, 'not_found']);
  // Refused before anything is written, the audit log included.
  const written = await h.db.select({ action: schema.auditLog.action }).from(schema.auditLog);
  expect(written).toEqual([]);
});
