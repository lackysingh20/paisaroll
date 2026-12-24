import { getMe, logout, refreshTokens, verifyOtp as verifyOtpRoute } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { DOC_VERSION, expectContract, useHarness, uuid } from '../support/harness';

const h = useHarness();
const PHONE = '+919876543210';
const REQUIRED = [
  { type: 'terms_privacy', documentVersion: DOC_VERSION },
  { type: 'account_updates', documentVersion: DOC_VERSION },
];
const DAY = 24 * 3600 * 1000;

async function verifyWith(body: Record<string, unknown>, phone = PHONE) {
  const deviceId = uuid();
  const sent = await h.sendOtp(phone, deviceId);
  return h.call('POST', '/auth/otp/verify', {
    body: {
      otpRequestId: sent.body.otpRequestId,
      phone,
      code: h.sender.lastCodeFor(phone),
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      consents: [],
      ageConfirmed: true,
      ...body,
    },
  });
}

describe('first sign-in', () => {
  it('creates the user with an 8-character referral code and returns tokens', async () => {
    const res = await verifyWith({
      consents: [
        { type: 'terms_privacy', documentVersion: DOC_VERSION },
        { type: 'account_updates', documentVersion: DOC_VERSION },
      ],
    });
    expectContract(res, verifyOtpRoute, 200);
    expect(res.body.isNewUser).toBe(true);
    expect(res.body.user).toMatchObject({
      phoneMasked: '+91 ••••• ••210',
      name: null,
      email: null,
    });
    expect(res.body.user.referralCode).toMatch(/^[23456789A-HJ-NP-Z]{8}$/);
    expect(res.body.tokens).toMatchObject({
      accessTokenExpiresInSeconds: 1800,
      refreshTokenExpiresInSeconds: 2592000,
    });
  });

  it('stores the number encrypted and hashed, never in plain text', async () => {
    await h.signIn(PHONE);
    const { rows } = await h.pool.query('select * from users');
    expect(JSON.stringify(rows)).not.toContain('9876543210');
    expect(rows[0].phone_enc.includes(Buffer.from('9876543210'))).toBe(false);
  });

  it('requires both consents from a new user, and keeps the code usable', async () => {
    const deviceId = uuid();
    const sent = await h.sendOtp(PHONE, deviceId);
    const body = {
      otpRequestId: sent.body.otpRequestId,
      phone: PHONE,
      code: h.sender.lastCodeFor(PHONE),
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      ageConfirmed: true,
    };
    const missing = await h.call('POST', '/auth/otp/verify', {
      body: { ...body, consents: [{ type: 'terms_privacy', documentVersion: DOC_VERSION }] },
    });
    expectContract(missing, verifyOtpRoute, 400);
    expect(missing.body.error.code).toBe('consents_required');
    const ok = await h.call('POST', '/auth/otp/verify', {
      body: {
        ...body,
        consents: [
          { type: 'terms_privacy', documentVersion: DOC_VERSION },
          { type: 'account_updates', documentVersion: DOC_VERSION },
        ],
      },
    });
    expect(ok.status).toBe(200);
  });

  it('refuses a consent given against an old document version', async () => {
    const res = await verifyWith({
      consents: [
        { type: 'terms_privacy', documentVersion: '2025-01-01' },
        { type: 'account_updates', documentVersion: DOC_VERSION },
      ],
    });
    expectContract(res, verifyOtpRoute, 400);
    expect(res.body.error.code).toBe('consent_version_outdated');
  });

  it('records each consent with user, type, version, time, install id, app version and IP', async () => {
    h.clock.set('2026-12-06T05:00:00.000Z');
    const { deviceId, user } = await h.signIn(PHONE);
    const rows = await h.db.select().from(schema.consents);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({
        userId: user.id,
        status: 'granted',
        documentVersion: DOC_VERSION,
        installId: deviceId,
        appVersion: '1.0.0',
        ip: '203.0.113.10',
      });
      expect(row.createdAt.toISOString()).toBe('2026-12-06T05:00:00.000Z');
    }
    expect(rows.map((r) => r.type).sort()).toEqual(['account_updates', 'terms_privacy']);
  });

  it('records the referrer for a valid code typed in any case, and ignores an unknown one', async () => {
    const friend = await h.signIn('+919811111111');
    const referred = await h.signIn(PHONE, {
      referralCode: friend.user.referralCode.toLowerCase(),
    });
    const stranger = await h.signIn('+919822222222', { referralCode: 'ZZZZZZZZ' });
    const rows = await h.db
      .select({ id: schema.users.id, referredBy: schema.users.referredBy })
      .from(schema.users);
    const byId = new Map(rows.map((r) => [r.id, r.referredBy]));
    expect(byId.get(referred.user.id)).toBe(friend.user.id);
    expect(byId.get(stranger.user.id)).toBeNull();
  });
});

describe('returning sign-in', () => {
  it('finds the same user without asking for consents again', async () => {
    const first = await h.signIn(PHONE);
    const again = await h.signIn(PHONE, { consents: [] });
    expect(again.isNewUser).toBe(false);
    expect(again.user.id).toBe(first.user.id);
    expect(again.user.referralCode).toBe(first.user.referralCode);
  });
});

describe('one active device (SH-BRD §4.4)', () => {
  it('signing in on a new install signs the old one out at once', async () => {
    const old = await h.signIn(PHONE);
    expect((await h.call('GET', '/me', { token: old.tokens.accessToken })).status).toBe(200);
    const fresh = await h.signIn(PHONE, { consents: [] });

    const stale = await h.call('GET', '/me', { token: old.tokens.accessToken });
    expectContract(stale, getMe, 401);
    expect(stale.body.error.code).toBe('session_revoked');
    const staleRefresh = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: old.tokens.refreshToken, deviceId: old.deviceId },
    });
    expect(staleRefresh.body.error.code).toBe('session_revoked');
    expect((await h.call('GET', '/me', { token: fresh.tokens.accessToken })).status).toBe(200);

    const devices = await h.db.select().from(schema.devices);
    expect(devices.filter((d) => d.active).map((d) => d.installId)).toEqual([fresh.deviceId]);
    const revoked = await h.db
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.revokedReason, 'signed_in_elsewhere'));
    expect(revoked).toHaveLength(1);
  });

  it('signing in again on the same install reuses the device and revokes its old session', async () => {
    const deviceId = uuid();
    const first = await h.signIn(PHONE, { deviceId });
    await h.signIn(PHONE, { deviceId, consents: [] });
    expect((await h.call('GET', '/me', { token: first.tokens.accessToken })).status).toBe(401);
    expect(await h.db.select().from(schema.devices)).toHaveLength(1);
  });
});

describe('attestation (never blocks sign-in)', () => {
  it('stores passed, failed and unverified results on the device', async () => {
    const passed = await h.signIn('+919811111111', { attestation: 'pass' });
    const failed = await h.signIn('+919822222222', { attestation: 'fail' });
    const none = await h.signIn('+919833333333');
    const rows = await h.db.select().from(schema.devices);
    const byInstall = new Map(rows.map((d) => [d.installId, d]));
    expect(byInstall.get(passed.deviceId)?.attestation).toBe('passed');
    expect(byInstall.get(passed.deviceId)?.attestedAt).not.toBeNull();
    expect(byInstall.get(failed.deviceId)?.attestation).toBe('failed');
    expect(byInstall.get(none.deviceId)?.attestation).toBe('unverified');
    expect(failed.tokens.accessToken).toBeTruthy();
  });
});

describe('POST /auth/refresh', () => {
  it('rotates the refresh token and issues a new access token', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    expectContract(res, refreshTokens, 200);
    expect(res.body.refreshToken).not.toBe(me.tokens.refreshToken);
    expect((await h.call('GET', '/me', { token: res.body.accessToken })).status).toBe(200);
    const next = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: res.body.refreshToken, deviceId: me.deviceId },
    });
    expect(next.status).toBe(200);
  });

  it('revokes the whole family when a rotated token is presented again (RFC 9700)', async () => {
    const me = await h.signIn(PHONE);
    const rotated = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    // The phone received the new pair. Past the lost-response grace window (60 s, same install), a
    // second use is reuse.
    await h.call('GET', '/me', { token: rotated.body.accessToken });
    h.clock.advance(61_000);
    const reuse = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    expectContract(reuse, refreshTokens, 401);
    expect(reuse.body.error.code).toBe('refresh_reused');
    // The legitimate holder's newer tokens die with the family.
    expect(
      (
        await h.call('POST', '/auth/refresh', {
          body: { refreshToken: rotated.body.refreshToken, deviceId: me.deviceId },
        })
      ).body.error.code,
    ).toBe('session_revoked');
    expect((await h.call('GET', '/me', { token: rotated.body.accessToken })).body.error.code).toBe(
      'session_revoked',
    );
    const audit = await h.db.select().from(schema.auditLog);
    expect(audit).toMatchObject([
      { actorType: 'system', action: 'session.refresh_reused', targetUserId: me.user.id },
    ]);
  });

  it('slides: each rotation lasts 30 days from its own issue', async () => {
    const me = await h.signIn(PHONE);
    h.clock.advance(29 * DAY);
    const r1 = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    expect(r1.status).toBe(200);
    h.clock.advance(30 * DAY - 1);
    expect(
      (
        await h.call('POST', '/auth/refresh', {
          body: { refreshToken: r1.body.refreshToken, deviceId: me.deviceId },
        })
      ).status,
    ).toBe(200);
  });

  it('refuses a token at 30 days without use', async () => {
    const me = await h.signIn(PHONE);
    h.clock.advance(30 * DAY);
    const res = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
    });
    expect(res.body.error.code).toBe('refresh_invalid');
  });

  it('refuses unknown tokens and tokens presented from another install', async () => {
    const me = await h.signIn(PHONE);
    expect(
      (
        await h.call('POST', '/auth/refresh', {
          body: { refreshToken: 'nope', deviceId: me.deviceId },
        })
      ).body.error.code,
    ).toBe('refresh_invalid');
    expect(
      (
        await h.call('POST', '/auth/refresh', {
          body: { refreshToken: me.tokens.refreshToken, deviceId: uuid() },
        })
      ).body.error.code,
    ).toBe('refresh_invalid');
  });
});

describe('POST /auth/logout', () => {
  it('ends the session, clears the push token and leaves no active device', async () => {
    const me = await h.signIn(PHONE);
    await h.call('PUT', '/devices/push-token', {
      token: me.tokens.accessToken,
      body: { expoPushToken: 'ExponentPushToken[abc]' },
    });
    const res = await h.call('POST', '/auth/logout', { token: me.tokens.accessToken, body: {} });
    expectContract(res, logout, 204);
    expect((await h.call('GET', '/me', { token: me.tokens.accessToken })).body.error.code).toBe(
      'session_revoked',
    );
    expect(
      (
        await h.call('POST', '/auth/refresh', {
          body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
        })
      ).status,
    ).toBe(401);
    const [device] = await h.db.select().from(schema.devices);
    expect(device).toMatchObject({ expoPushToken: null, active: false });
  });

  it('works without a body', async () => {
    const me = await h.signIn(PHONE);
    expect((await h.call('POST', '/auth/logout', { token: me.tokens.accessToken })).status).toBe(
      204,
    );
  });
});

describe('sign-up rules (contracts pass 2)', () => {
  it('accepts only terms_privacy, account_updates and marketing at sign-up, keeping the code usable', async () => {
    const deviceId = uuid();
    const sent = await h.sendOtp(PHONE, deviceId);
    const body = {
      otpRequestId: sent.body.otpRequestId,
      phone: PHONE,
      code: h.sender.lastCodeFor(PHONE),
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      ageConfirmed: true,
    };
    for (const type of ['reminders', 'analytics', 'parser_improvement', 'statement_processing']) {
      const res = await h.call('POST', '/auth/otp/verify', {
        body: { ...body, consents: [...REQUIRED, { type, documentVersion: DOC_VERSION }] },
      });
      expectContract(res, verifyOtpRoute, 400);
      expect(res.body.error.code).toBe('invalid_request');
    }
    const ok = await h.call('POST', '/auth/otp/verify', {
      body: {
        ...body,
        consents: [...REQUIRED, { type: 'marketing', documentVersion: DOC_VERSION }],
      },
    });
    expect(ok.status).toBe(200);
    const rows = await h.db.select().from(schema.consents);
    expect(rows.map((r) => r.type).sort()).toEqual([
      'account_updates',
      'marketing',
      'terms_privacy',
    ]);
  });

  it('needs the 18+ tick from a new user, and keeps the code usable', async () => {
    const deviceId = uuid();
    const sent = await h.sendOtp(PHONE, deviceId);
    const body = {
      otpRequestId: sent.body.otpRequestId,
      phone: PHONE,
      code: h.sender.lastCodeFor(PHONE),
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      consents: REQUIRED,
    };
    const missing = await h.call('POST', '/auth/otp/verify', { body });
    expectContract(missing, verifyOtpRoute, 400);
    expect(missing.body.error.code).toBe('age_confirmation_required');
    expect(await h.db.select().from(schema.users)).toHaveLength(0);
    const ok = await h.call('POST', '/auth/otp/verify', { body: { ...body, ageConfirmed: true } });
    expect(ok.status).toBe(200);
  });

  it('asks for the consents before the 18+ tick', async () => {
    const res = await verifyWith({ consents: [], ageConfirmed: undefined });
    expect(res.body.error.code).toBe('consents_required');
  });

  it('ignores consents, the 18+ tick and an invite code from an existing user', async () => {
    const friend = await h.signIn('+919811111111');
    const first = await h.signIn(PHONE);
    const res = await verifyWith({
      consents: [
        { type: 'terms_privacy', documentVersion: '0.1' },
        { type: 'marketing', documentVersion: DOC_VERSION },
      ],
      ageConfirmed: undefined,
      referralCode: friend.user.referralCode,
    });
    expectContract(res, verifyOtpRoute, 200);
    expect(res.body.user.id).toBe(first.user.id);
    const rows = await h.db
      .select()
      .from(schema.consents)
      .where(eq(schema.consents.userId, first.user.id));
    expect(rows.map((r) => r.type).sort()).toEqual(['account_updates', 'terms_privacy']);
    const [user] = await h.db.select().from(schema.users).where(eq(schema.users.id, first.user.id));
    expect(user!.referredBy).toBeNull();
  });

  it('records the locale, actor, surface and request id on each grant', async () => {
    const res = await verifyWith(
      {
        consents: [
          { type: 'terms_privacy', documentVersion: DOC_VERSION, locale: 'hi' },
          { type: 'account_updates', documentVersion: DOC_VERSION },
        ],
      },
      PHONE,
    );
    expect(res.status).toBe(200);
    const rows = await h.db.select().from(schema.consents);
    const byType = new Map(rows.map((r) => [r.type, r]));
    expect(byType.get('terms_privacy')).toMatchObject({
      locale: 'hi',
      actor: 'user',
      surface: 'app',
    });
    expect(byType.get('account_updates')).toMatchObject({
      locale: 'en',
      actor: 'user',
      surface: 'app',
    });
    expect(rows.every((r) => r.requestId === res.headers.get('x-request-id'))).toBe(true);
  });
});

describe('users.status at sign-in', () => {
  it('signs in an account waiting for deletion and says when it will be deleted', async () => {
    const me = await h.signIn(PHONE);
    const scheduledFor = new Date('2027-01-04T18:30:00.000Z');
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, me.user.id));
    await h.db.insert(schema.privacyRequests).values({
      userId: me.user.id,
      kind: 'delete',
      status: 'scheduled',
      requestedAt: h.clock.now(),
      dueAt: scheduledFor,
    });
    const res = await verifyWith({});
    expectContract(res, verifyOtpRoute, 200);
    expect(res.body.isNewUser).toBe(false);
    expect(res.body.user.deletionScheduledFor).toBe(scheduledFor.toISOString());
    const meNow = await h.call('GET', '/me', { token: res.body.tokens.accessToken });
    expectContract(meNow, getMe, 200);
    expect(meNow.body.deletionScheduledFor).toBe(scheduledFor.toISOString());
  });

  it('leaves deletionScheduledFor out for an active account', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('GET', '/me', { token: me.tokens.accessToken });
    expect(res.body).not.toHaveProperty('deletionScheduledFor');
  });
});

describe('refresh lost-response grace window (auth-sessions §6, PROPOSED 60 s)', () => {
  const refresh = (refreshToken: string, deviceId: string) =>
    h.call('POST', '/auth/refresh', { body: { refreshToken, deviceId } });

  it('lets the same install retry a token whose answer was lost, and only the newest token works', async () => {
    const me = await h.signIn(PHONE);
    const lost = await refresh(me.tokens.refreshToken, me.deviceId);
    expect(lost.status).toBe(200);
    h.clock.advance(5_000);
    const retry = await refresh(me.tokens.refreshToken, me.deviceId);
    expectContract(retry, refreshTokens, 200);
    expect(retry.body.refreshToken).not.toBe(lost.body.refreshToken);
    // The lost answer's token was replaced: using it now is refused, not treated as theft.
    expect((await refresh(lost.body.refreshToken, me.deviceId)).body.error.code).toBe(
      'session_revoked',
    );
    // A second retry inside the window also works.
    const again = await refresh(me.tokens.refreshToken, me.deviceId);
    expect(again.status).toBe(200);
    expect((await refresh(retry.body.refreshToken, me.deviceId)).body.error.code).toBe(
      'session_revoked',
    );
    const next = await refresh(again.body.refreshToken, me.deviceId);
    expect(next.status).toBe(200);
    expect(await h.db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it('allows the retry at exactly 60 s and, once the new pair was used, treats 1 ms later as reuse', async () => {
    const a = await h.signIn(PHONE);
    await refresh(a.tokens.refreshToken, a.deviceId);
    h.clock.advance(60_000);
    expect((await refresh(a.tokens.refreshToken, a.deviceId)).status).toBe(200);

    const b = await h.signIn('+919811111111');
    const received = await refresh(b.tokens.refreshToken, b.deviceId);
    await h.call('GET', '/me', { token: received.body.accessToken });
    h.clock.advance(60_001);
    expect((await refresh(b.tokens.refreshToken, b.deviceId)).body.error.code).toBe(
      'refresh_reused',
    );
  });

  it('treats the old token as reuse once a newer one has been used', async () => {
    const me = await h.signIn(PHONE);
    const r2 = await refresh(me.tokens.refreshToken, me.deviceId);
    const r3 = await refresh(r2.body.refreshToken, me.deviceId);
    expect(r3.status).toBe(200);
    const reuse = await refresh(me.tokens.refreshToken, me.deviceId);
    expect(reuse.body.error.code).toBe('refresh_reused');
    expect((await refresh(r3.body.refreshToken, me.deviceId)).body.error.code).toBe(
      'session_revoked',
    );
  });

  it('treats the old token from another install as reuse', async () => {
    const me = await h.signIn(PHONE);
    const r2 = await refresh(me.tokens.refreshToken, me.deviceId);
    const theft = await refresh(me.tokens.refreshToken, uuid());
    expect(theft.body.error.code).toBe('refresh_reused');
    expect((await refresh(r2.body.refreshToken, me.deviceId)).body.error.code).toBe(
      'session_revoked',
    );
  });
});
