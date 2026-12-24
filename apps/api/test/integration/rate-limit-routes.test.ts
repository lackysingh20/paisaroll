import { schema } from '@paisaroll/db';
import { like } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_LIMITS, AUTH_LIMITS, METRICS_POLICY } from '../../src/core/policy';
import { SYNC_POLICY } from '../../src/modules/entries/policy';
import { STATEMENT_POLICY } from '../../src/modules/statements/policy';
import { useAdminHarness, type StaffIdentity } from '../support/admin-harness';
import { DOC_VERSION } from '../support/harness';
import { istDay, nextPhone } from './domain/helpers';

/**
 * The rate limit of every write route in the two OpenAPI specs. A route with no entry here fails
 * the first test, so a new write route can't ship without someone deciding its limit.
 *
 * Per-number OTP limits and the wrong-code lock are in otp.test.ts and otp-limits-shared.test.ts.
 * Cloud Armor's per-IP limits sit in front of all of these (infra, not tested here).
 */
const h = useAdminHarness();
const IP = '198.51.100.7';
const ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

type Answer = { status: number; headers: Headers; body: { error?: { code: string } } | undefined };
type Limit =
  /** Counted in `rate_limits` under a key starting with `counter`. */
  | { counter: string; limit: number }
  /** Needs a one-time code: 3 wrong ones lock the number, and codes are limited per number. */
  | 'one-time code'
  /** No limit of its own: only Cloud Armor's general per-IP one. The owner question is in the lane S status file. */
  | 'none';

const LIMITS: Record<string, Limit[]> = {
  'POST /metrics/funnel': [{ counter: 'funnel:ip:', limit: METRICS_POLICY.funnelPerIp.limit }],
  'POST /auth/otp/send': [
    { counter: 'otp_send:device:', limit: AUTH_LIMITS.otpSendPerDevice.limit },
    { counter: 'otp_send:ip:', limit: AUTH_LIMITS.otpSendPerIp.limit },
  ],
  'POST /auth/otp/verify': [
    { counter: 'verify:device:', limit: AUTH_LIMITS.verifyPerDevice.limit },
    { counter: 'verify:ip:', limit: AUTH_LIMITS.verifyPerIp.limit },
  ],
  'POST /auth/refresh': [
    { counter: 'refresh:device:', limit: AUTH_LIMITS.refreshPerDevice.limit },
    { counter: 'refresh:ip:', limit: AUTH_LIMITS.refreshPerIp.limit },
  ],
  'POST /web/privacy/delete/otp': [
    { counter: 'otp_send:ip:', limit: AUTH_LIMITS.otpSendPerIp.limit },
  ],
  'POST /web/privacy/delete': [{ counter: 'verify:ip:', limit: AUTH_LIMITS.verifyPerIp.limit }],
  'POST /entries': [{ counter: 'sync-push:', limit: SYNC_POLICY.pushesPerMinute }],
  'POST /statements': [{ counter: 'statement-upload:', limit: STATEMENT_POLICY.uploadsPerDay }],
  'POST /admin/users/{id}/reveal': [
    { counter: 'admin-reveal:', limit: ADMIN_LIMITS.revealsPerStaffPerHour },
  ],

  'POST /me/phone': ['one-time code'],
  'POST /privacy/export': ['one-time code'],
  'POST /privacy/delete': ['one-time code'],

  'POST /auth/logout': ['none'],
  'PATCH /me': ['none'],
  'PUT /me/moments/{moment}': ['none'],
  'PUT /consents/{type}': ['none'],
  'PUT /devices/push-token': ['none'],
  'PUT /notification-prefs': ['none'],
  'POST /privacy/delete/cancel': ['none'],
  'POST /webhooks/revenuecat': ['none'],
  'PUT /profile/financial': ['none'],
  'PUT /tracker/profile': ['none'],
  'PUT /tracker/balance': ['none'],
  'PUT /categories/map': ['none'],
  'POST /parser/corrections': ['none'],
  'POST /goals': ['none'],
  'PATCH /goals/{id}': ['none'],
  'DELETE /goals/{id}': ['none'],
  'POST /goals/{id}/deposits': ['none'],
  'POST /bills': ['none'],
  'PATCH /bills/{id}': ['none'],
  'DELETE /bills/{id}': ['none'],
  'POST /bills/{id}/paid': ['none'],
  'POST /bills/{id}/skip': ['none'],
  'POST /statements/{id}/apply': ['none'],
  'DELETE /statements/{id}/data': ['none'],
  'POST /streak/freezes': ['none'],
  'POST /themes/{theme}/purchase': ['none'],
  'PUT /themes/selected': ['none'],
  'POST /checkins/{id}/complete': ['none'],

  // Owner, conflict log 107 H2: reveals are the only limited action in the console.
  'POST /admin/users/search': ['none'],
  'POST /admin/users/{id}/sessions/revoke': ['none'],
  'POST /admin/users/{id}/otp/unlock': ['none'],
  'POST /admin/users/{id}/consents/{type}/withdraw': ['none'],
  'POST /admin/privacy/requests/{id}/retry': ['none'],
  'POST /admin/privacy/requests/{id}/notes': ['none'],
  'POST /admin/coins/adjust': ['none'],
  'POST /admin/referrals/{id}/decision': ['none'],
  'PUT /admin/config': ['none'],
  'PUT /admin/content/{key}': ['none'],
  'POST /admin/content/{key}/publish': ['none'],
  'POST /admin/content/{key}/rollback': ['none'],
  'POST /admin/staff': ['none'],
  'PATCH /admin/staff/{id}': ['none'],
};

interface Operation {
  responses: Record<string, unknown>;
}
function writeRoutes(file: string): [string, Operation][] {
  const url = new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url);
  const { paths } = JSON.parse(readFileSync(url, 'utf8')) as {
    paths: Record<string, Record<string, Operation>>;
  };
  return Object.entries(paths).flatMap(([path, methods]) =>
    Object.entries(methods)
      .filter(([method]) => method !== 'get')
      .map(([method, op]): [string, Operation] => [`${method.toUpperCase()} ${path}`, op]),
  );
}
const routes = [...writeRoutes('openapi.json'), ...writeRoutes('admin-openapi.json')];

describe('the table', () => {
  it('has every write route of both apis, and no other', () => {
    expect(Object.keys(LIMITS).sort()).toEqual(routes.map(([route]) => route).sort());
  });

  it('matches the contract: a counted route declares 429, an unlimited one does not', () => {
    const declares429 = (kind: (l: Limit) => boolean) =>
      routes
        .filter(([route]) => LIMITS[route]?.some(kind))
        .map(([route, op]) => [route, '429' in op.responses]);
    expect(declares429((l) => typeof l === 'object').filter(([, declared]) => !declared)).toEqual(
      [],
    );
    expect(declares429((l) => l === 'none').filter(([, declared]) => declared)).toEqual([]);
  });
});

describe('each counted route takes its last allowed request and refuses the next', () => {
  let member: Awaited<ReturnType<typeof h.signIn>>;
  let staff: StaffIdentity;
  beforeEach(async () => {
    member = await h.signIn(nextPhone());
    staff = await h.addStaff('support');
    // The upload's consent has no version in the shared seed.
    await h.db.update(schema.appConfig).set({
      values: { 'consent.statement_processing.version': DOC_VERSION },
    });
    await h.db.delete(schema.rateLimits);
  });

  const post = (path: string, body: unknown, token?: string): Promise<Answer> =>
    h.call('POST', path, { body, ip: IP, ...(token ? { token } : {}) });

  const send: Record<string, () => Promise<Answer>> = {
    'POST /metrics/funnel': () =>
      post('/metrics/funnel', { step: 'intro_viewed', day: istDay(h.clock.now()) }),
    // A new number each time, so its own limits stay out of the way.
    'POST /auth/otp/send': () =>
      post('/auth/otp/send', { phone: nextPhone(), deviceId: member.deviceId }),
    'POST /auth/otp/verify': () =>
      post('/auth/otp/verify', {
        otpRequestId: randomUUID(),
        phone: nextPhone(),
        code: '123456',
        device: { deviceId: member.deviceId, platform: 'android', appVersion: '1.0.0' },
        consents: [],
      }),
    'POST /auth/refresh': () =>
      post('/auth/refresh', { refreshToken: 'not-a-token', deviceId: member.deviceId }),
    'POST /web/privacy/delete/otp': () => post('/web/privacy/delete/otp', { phone: nextPhone() }),
    'POST /web/privacy/delete': () =>
      post('/web/privacy/delete', {
        phone: nextPhone(),
        otpRequestId: randomUUID(),
        code: '123456',
      }),
    'POST /entries': () =>
      post(
        '/entries',
        {
          deviceId: member.deviceId,
          clientTime: h.clock.now().toISOString(),
          outboxOldestAgeSec: 0,
          events: [
            {
              eventId: randomUUID(),
              entityId: randomUUID(),
              occurredAt: h.clock.now().toISOString(),
              op: 'day.no_spend',
              payload: { day: istDay(h.clock.now()) },
            },
          ],
        },
        member.tokens.accessToken,
      ),
    'POST /statements': async () => {
      const form = new FormData();
      form.set('file', new Blob(['%PDF-1.7\n'], { type: 'application/pdf' }), 's.pdf');
      form.set('consentDocumentVersion', DOC_VERSION);
      const res = await h.app.request('/statements', {
        method: 'POST',
        headers: { authorization: `Bearer ${member.tokens.accessToken}` },
        body: form,
      });
      return { status: res.status, headers: res.headers, body: (await res.json()) as never };
    },
    'POST /admin/users/{id}/reveal': () =>
      h.adminCall('POST', `/admin/users/${ID}/reveal`, {
        as: staff,
        body: {
          field: 'phone',
          reasonCode: 'support_request',
          reason: 'Support ticket 4821: user cannot sign in',
        },
      }),
  };

  const counted = Object.entries(LIMITS).flatMap(([route, limits]) =>
    limits.flatMap((l) =>
      typeof l === 'object' ? [[route, l.limit, l.counter] as [string, number, string]] : [],
    ),
  );

  it.each(counted)('%s: %i by %s', async (route, limit, counter) => {
    const mine = like(schema.rateLimits.key, `${counter}%`);
    const first = await send[route]!();
    expect(first.status).not.toBe(429);
    const [row] = await h.db.select().from(schema.rateLimits).where(mine);
    expect(row).toMatchObject({ count: 1 });

    await h.db
      .update(schema.rateLimits)
      .set({ count: limit - 1 })
      .where(mine);
    expect((await send[route]!()).status).not.toBe(429);

    const over = await send[route]!();
    expect([over.status, over.body?.error?.code]).toEqual([429, 'rate_limited']);
    expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});
