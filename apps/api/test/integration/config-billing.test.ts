import { getConfig, getEntitlements, revenuecatWebhook } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../support/harness';

const SECRET = 'Bearer rc-webhook-secret-for-tests-only';
const h = useHarness({ env: { REVENUECAT_WEBHOOK_SECRET: SECRET } });
const PHONE = '+919876543210';

describe('GET /config', () => {
  it('is public and cacheable, with Plus and partner products off', async () => {
    const res = await h.call('GET', '/config');
    expectContract(res, getConfig, 200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.body.flags).toEqual({ plusEnabled: false, partnerProductsEnabled: false });
    expect(res.body.values['consent.terms_privacy.version']).toBeDefined();
  });

  it('serves the highest version, and treats a missing flag as off', async () => {
    await h.db.insert(schema.appConfig).values({
      version: 99,
      flags: { newHome: true },
      values: { 'copy.welcome': 'v2' },
      minAndroidVersion: '1.2.0',
      minIosVersion: '1.3.0',
      publishedBy: 'test',
      reason: 'test',
    });
    const res = await h.call('GET', '/config');
    expectContract(res, getConfig, 200);
    expect(res.body).toEqual({
      configVersion: 99,
      flags: { newHome: true, plusEnabled: false, partnerProductsEnabled: false },
      minSupportedAppVersion: { android: '1.2.0', ios: '1.3.0' },
      values: { 'copy.welcome': 'v2' },
    });
  });

  it('answers 503 config_unavailable when nothing is published', async () => {
    await h.db.delete(schema.appConfig);
    const res = await h.call('GET', '/config');
    expectContract(res, getConfig, 503);
    expect(res.body.error.code).toBe('config_unavailable');
  });
});

describe('GET /entitlements', () => {
  it('needs a token', async () => {
    expectContract(await h.call('GET', '/entitlements'), getEntitlements, 401);
  });

  it('says Plus is off and nothing is active for a new user', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('GET', '/entitlements', { token: me.tokens.accessToken });
    expectContract(res, getEntitlements, 200);
    expect(res.body).toEqual({
      plusEnabled: false,
      plus: { active: false, source: 'none', expiresAt: null },
    });
  });

  it('reads only the caller’s own row', async () => {
    const me = await h.signIn(PHONE);
    const other = await h.signIn('+919811111111');
    const expiresAt = new Date('2027-12-06T00:00:00.000Z');
    await h.db
      .insert(schema.entitlements)
      .values({ userId: other.user.id, plusActive: true, source: 'promo', expiresAt });
    const mine = await h.call('GET', '/entitlements', { token: me.tokens.accessToken });
    expect(mine.body.plus.active).toBe(false);
    const theirs = await h.call('GET', '/entitlements', { token: other.tokens.accessToken });
    expect(theirs.body.plus).toEqual({
      active: true,
      source: 'promo',
      expiresAt: expiresAt.toISOString(),
    });
  });
});

describe('POST /webhooks/revenuecat (inert while Plus is off)', () => {
  const event = (id: string) => ({ event: { id, type: 'INITIAL_PURCHASE', app_user_id: 'x' } });

  it('refuses a wrong or missing secret', async () => {
    const wrong = await h.call('POST', '/webhooks/revenuecat', {
      body: event('e1'),
      headers: { authorization: 'Bearer nope' },
    });
    expectContract(wrong, revenuecatWebhook, 401);
    const missing = await h.call('POST', '/webhooks/revenuecat', { body: event('e1') });
    expectContract(missing, revenuecatWebhook, 400);
    expect(await h.db.select().from(schema.webhookEvents)).toHaveLength(0);
  });

  it('records each event once and changes no entitlement', async () => {
    const me = await h.signIn(PHONE);
    for (let i = 0; i < 2; i++) {
      const res = await h.call('POST', '/webhooks/revenuecat', {
        body: event('evt-1'),
        headers: { authorization: SECRET },
      });
      expectContract(res, revenuecatWebhook, 200);
      expect(res.body).toEqual({ received: true });
    }
    const rows = await h.db.select().from(schema.webhookEvents);
    expect(rows).toMatchObject([{ provider: 'revenuecat', eventId: 'evt-1', processedAt: null }]);
    expect(await h.db.select().from(schema.entitlements)).toHaveLength(0);
    const ent = await h.call('GET', '/entitlements', { token: me.tokens.accessToken });
    expect(ent.body.plus.active).toBe(false);
    expect(h.logs.lines.join('\n')).not.toContain('rc-webhook-secret');
  });
});
