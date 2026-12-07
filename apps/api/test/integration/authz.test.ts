import type { RouteConfig } from '@hono/zod-openapi';
import { appRoutes } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { createJwt } from '../../src/core/jwt';
import { honoPath } from '../../src/core/router';
import { DOC_VERSION, useHarness, uuid } from '../support/harness';

const h = useHarness();

/** api.md rule 5: these are the only app routes without a bearer token. */
const PUBLIC = [
  'GET /health',
  'GET /config',
  'POST /auth/otp/send',
  'POST /auth/otp/verify',
  'POST /auth/refresh',
  'POST /webhooks/revenuecat',
  'POST /metrics/funnel',
  'POST /web/privacy/delete/otp',
  'POST /web/privacy/delete',
];

const secured = appRoutes.filter((r) => !PUBLIC.includes(`${r.method.toUpperCase()} ${r.path}`));
const samplePath = (path: string) =>
  honoPath(path).replace(':type', 'marketing').replace(':id', uuid());

describe('authentication on every secured route', () => {
  it('marks exactly the non-public routes as secured in the contract', () => {
    for (const route of appRoutes as readonly RouteConfig[]) {
      const isPublic = PUBLIC.includes(`${route.method.toUpperCase()} ${route.path}`);
      expect(Boolean(route.security?.length), `${route.method} ${route.path}`).toBe(!isPublic);
    }
  });

  it.each(secured.map((r) => [r.method.toUpperCase(), r.path] as const))(
    '%s %s needs a token',
    async (method, path) => {
      const res = await h.call(method, samplePath(path), method === 'GET' ? {} : { body: {} });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthorized');
    },
  );

  it.each(secured.map((r) => [r.method.toUpperCase(), r.path] as const))(
    '%s %s refuses a forged token',
    async (method, path) => {
      const forged = createJwt({ current: 'f'.repeat(64), clock: h.clock }).sign({
        sub: uuid(),
        sid: uuid(),
        did: uuid(),
      });
      const res = await h.call(method, samplePath(path), {
        ...(method === 'GET' ? {} : { body: {} }),
        token: forged,
      });
      expect(res.status).toBe(401);
    },
  );

  it('refuses a validly signed token whose session or device does not match', async () => {
    const me = await h.signIn('+919876543210');
    const claims = JSON.parse(
      Buffer.from(me.tokens.accessToken.split('.')[1]!, 'base64url').toString(),
    );
    const otherDevice = h.deps.jwt.sign({ sub: claims.sub, sid: claims.sid, did: uuid() });
    const otherUser = h.deps.jwt.sign({ sub: uuid(), sid: claims.sid, did: claims.did });
    expect((await h.call('GET', '/me', { token: otherDevice })).status).toBe(401);
    expect((await h.call('GET', '/me', { token: otherUser })).status).toBe(401);
  });
});

describe('user A can never read or change user B (IDOR)', () => {
  it('scopes every account route to the token’s user', async () => {
    const a = await h.signIn('+919811111111');
    const b = await h.signIn('+919822222222');
    const asA = { token: a.tokens.accessToken };

    expect((await h.call('GET', '/me', asA)).body.id).toBe(a.user.id);
    await h.call('PATCH', '/me', { ...asA, body: { name: 'Alice' } });
    await h.call('PUT', '/consents/marketing', {
      ...asA,
      body: { status: 'granted', documentVersion: DOC_VERSION },
    });
    await h.call('PUT', '/devices/push-token', {
      ...asA,
      body: { expoPushToken: 'ExponentPushToken[a]' },
    });

    const devices = (await h.call('GET', '/devices', asA)).body.devices;
    expect(devices.map((d: { deviceId: string }) => d.deviceId)).toEqual([a.deviceId]);
    const consents = (await h.call('GET', '/consents', asA)).body.consents;
    expect(consents).toHaveLength(3);

    // B is untouched by everything A did.
    const bMe = await h.call('GET', '/me', { token: b.tokens.accessToken });
    expect(bMe.body).toMatchObject({ id: b.user.id, name: null });
    const bConsents = (await h.call('GET', '/consents', { token: b.tokens.accessToken })).body
      .consents;
    expect(bConsents.map((c: { type: string }) => c.type).sort()).toEqual([
      'account_updates',
      'terms_privacy',
    ]);
    const rows = await h.db.select().from(schema.devices);
    expect(rows.find((d) => d.installId === b.deviceId)?.expoPushToken).toBeNull();
  });

  it("A can't rotate B's refresh token by naming A's install", async () => {
    const a = await h.signIn('+919811111111');
    const b = await h.signIn('+919822222222');
    const res = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: b.tokens.refreshToken, deviceId: a.deviceId },
    });
    expect(res.status).toBe(401);
  });

  it("A's logout doesn't sign B out", async () => {
    const a = await h.signIn('+919811111111');
    const b = await h.signIn('+919822222222');
    await h.call('POST', '/auth/logout', { token: a.tokens.accessToken });
    expect((await h.call('GET', '/me', { token: b.tokens.accessToken })).status).toBe(200);
  });

  it("A can't use a phone-change code sent from B's install", async () => {
    const a = await h.signIn('+919811111111');
    const b = await h.signIn('+919822222222');
    const sent = await h.sendOtp(
      '+919833333333',
      b.deviceId,
      { purpose: 'phone_change' },
      b.tokens.accessToken,
    );
    const code = h.sender.lastCodeFor('+919833333333');
    const res = await h.call('POST', '/me/phone', {
      token: a.tokens.accessToken,
      body: { otpRequestId: sent.body.otpRequestId, code, phone: '+919833333333' },
    });
    expect(res.status).toBe(410);
  });
});
