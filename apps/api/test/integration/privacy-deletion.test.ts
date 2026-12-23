import {
  cancelDeletion,
  getMe,
  requestDeletion as requestDeletionRoute,
  requestWebDeletion,
  sendWebDeletionOtp,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { requestDeletion } from '../../src/modules/privacy';
import { expectContract, useHarness } from '../support/harness';

const h = useHarness();
const PHONE = '+919876543210';
const OTHER = '+919811111111';
const WEB = 'https://paisaroll.com';
// The harness clock starts at 10:00 IST on 6 Dec 2026; day 30 starts 00:00 IST on 5 Jan 2027.
const DAY_30 = '2027-01-04T18:30:00.000Z';

/** A fresh delete code for the signed-in user, sent from the app. */
async function deleteProof(
  me: { tokens: { accessToken: string }; deviceId: string },
  phone = PHONE,
) {
  h.clock.advance(31_000);
  const sent = await h.sendOtp(phone, me.deviceId, { purpose: 'delete' }, me.tokens.accessToken);
  expect(sent.status).toBe(202);
  return { otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(phone)! };
}

describe('POST /privacy/delete (app)', () => {
  it('schedules deletion for day 30, switches the account off and signs it out everywhere', async () => {
    const me = await h.signIn(PHONE);
    await h.call('PUT', '/devices/push-token', {
      token: me.tokens.accessToken,
      body: { expoPushToken: 'ExponentPushToken[abc]' },
    });
    const res = await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: await deleteProof(me),
    });
    expectContract(res, requestDeletionRoute, 202);
    expect(res.body).toMatchObject({ status: 'scheduled', scheduledFor: DAY_30 });

    const [user] = await h.db.select().from(schema.users);
    expect(user?.status).toBe('deletion_scheduled');
    const after = await h.call('GET', '/me', { token: me.tokens.accessToken });
    expect(after.body.error.code).toBe('session_revoked');
    const [device] = await h.db.select().from(schema.devices);
    expect(device).toMatchObject({ active: false, expoPushToken: null });
    const audit = await h.db.select().from(schema.auditLog);
    expect(audit).toMatchObject([
      {
        action: 'privacy.deletion_requested',
        targetUserId: me.user.id,
        reason: 'user',
        details: { surface: 'app', reason: 'user', privacyRequestId: res.body.id },
      },
    ]);
  });

  it('needs a fresh delete code: a wrong code counts, a login code does not work', async () => {
    const me = await h.signIn(PHONE);
    const proof = await deleteProof(me);
    const wrong = await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: { ...proof, code: proof.code === '000000' ? '000001' : '000000' },
    });
    expectContract(wrong, requestDeletionRoute, 400);
    expect(wrong.body.error).toMatchObject({ code: 'otp_invalid', attemptsLeft: 2 });
    h.clock.advance(31_000);
    const login = await h.sendOtp(PHONE, me.deviceId);
    const withLogin = await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: { otpRequestId: login.body.otpRequestId, code: h.sender.lastCodeFor(PHONE) },
    });
    expectContract(withLogin, requestDeletionRoute, 410);
    expect((await h.db.select().from(schema.privacyRequests)).length).toBe(0);
  });
});

describe('signing in during the deletion wait (owner, conflict log 76)', () => {
  it('may read /me, keep the account or log out; everything else is 403 deletion_scheduled', async () => {
    const me = await h.signIn(PHONE);
    await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: await deleteProof(me),
    });
    h.clock.advance(60_000); // the user comes back later
    const back = await h.signIn(PHONE, { consents: [] });
    const token = back.tokens.accessToken;
    expectContract(await h.call('GET', '/me', { token }), getMe, 200);

    for (const [method, path, body] of [
      ['GET', '/me/moments', undefined],
      ['PATCH', '/me', { name: 'Asha' }],
      ['GET', '/consents', undefined],
      ['PUT', '/devices/push-token', { expoPushToken: 'ExponentPushToken[abc]' }],
    ] as const) {
      const res = await h.call(method, path, { token, ...(body ? { body } : {}) });
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(res.body.error.code, `${method} ${path}`).toBe('deletion_scheduled');
    }
    // Asking again, or asking for a code with the token, is refused the same way.
    const again = await h.sendOtp(PHONE, back.deviceId, { purpose: 'delete' }, token);
    expect(again.status).toBe(403);
    expect(again.body.error.code).toBe('deletion_scheduled');

    // A refreshed token is still restricted.
    const refreshed = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: back.tokens.refreshToken, deviceId: back.deviceId },
    });
    expect(refreshed.status).toBe(200);
    const moments = await h.call('GET', '/me/moments', { token: refreshed.body.accessToken });
    expect(moments.body.error.code).toBe('deletion_scheduled');

    // "Continue deleting" signs out again.
    const out = await h.call('POST', '/auth/logout', { token: refreshed.body.accessToken });
    expect(out.status).toBe(204);
    expect(await h.db.select().from(schema.privacyRequests)).toHaveLength(1);
  });

  it('the web page returns the waiting request instead of a second one', async () => {
    const me = await h.signIn(PHONE);
    const first = await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: await deleteProof(me),
    });
    h.clock.advance(31_000);
    const sent = await h.call('POST', '/web/privacy/delete/otp', { body: { phone: PHONE } });
    const again = await h.call('POST', '/web/privacy/delete', {
      body: {
        phone: PHONE,
        otpRequestId: sent.body.otpRequestId,
        code: h.sender.lastCodeFor(PHONE),
      },
    });
    expectContract(again, requestWebDeletion, 202);
    expect(again.body.id).toBe(first.body.id);
    expect(await h.db.select().from(schema.privacyRequests)).toHaveLength(1);
  });
});

describe('POST /privacy/delete/cancel ("Keep my account")', () => {
  it('cancels a waiting deletion after signing back in', async () => {
    const me = await h.signIn(PHONE);
    await h.call('POST', '/privacy/delete', {
      token: me.tokens.accessToken,
      body: await deleteProof(me),
    });
    h.clock.advance(60_000); // the user comes back later
    const back = await h.signIn(PHONE, { consents: [] });
    expect(back.user).toMatchObject({ deletionScheduledFor: DAY_30 });
    const res = await h.call('POST', '/privacy/delete/cancel', { token: back.tokens.accessToken });
    expectContract(res, cancelDeletion, 200);
    expect(res.body).toMatchObject({ status: 'cancelled', scheduledFor: DAY_30 });
    const meNow = await h.call('GET', '/me', { token: back.tokens.accessToken });
    expectContract(meNow, getMe, 200);
    expect(meNow.body).not.toHaveProperty('deletionScheduledFor');
    const [user] = await h.db.select().from(schema.users);
    expect(user?.status).toBe('active');
  });

  it('answers 404 when nothing is waiting', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('POST', '/privacy/delete/cancel', { token: me.tokens.accessToken });
    expectContract(res, cancelDeletion, 404);
  });
});

describe('web deletion page (/web/privacy/delete)', () => {
  const webSend = (phone: string, ip?: string) =>
    h.call('POST', '/web/privacy/delete/otp', {
      body: { phone },
      headers: { origin: WEB },
      ...(ip ? { ip } : {}),
    });

  it('answers the same whether or not the number has an account, sending a code only if it has', async () => {
    await h.signIn(PHONE);
    h.sender.sent.length = 0;
    const known = await webSend(PHONE);
    const unknown = await webSend(OTHER);
    expectContract(known, sendWebDeletionOtp, 202);
    expectContract(unknown, sendWebDeletionOtp, 202);
    expect(Object.keys(unknown.body).sort()).toEqual(Object.keys(known.body).sort());
    expect({ ...unknown.body, otpRequestId: 'x' }).toEqual({ ...known.body, otpRequestId: 'x' });
    expect(h.sender.sent.map((s) => s.phone)).toEqual([PHONE]);
  });

  it('answers the same when the SMS provider fails, which only a number with an account can cause', async () => {
    await h.signIn(PHONE);
    h.clock.advance(31_000);
    h.sender.failNext();
    const known = await webSend(PHONE);
    const unknown = await webSend(OTHER);
    expectContract(known, sendWebDeletionOtp, 202);
    expect({ ...known.body, otpRequestId: 'x' }).toEqual({ ...unknown.body, otpRequestId: 'x' });
    // Operations still see the failure.
    expect(h.logs.lines.some((l) => l.includes('"code":"otp_send_failed"'))).toBe(true);
  });

  it('applies the sign-in limits to every number, with or without an account', async () => {
    for (const phone of [PHONE, OTHER]) {
      for (let i = 0; i < 3; i++) {
        expect((await webSend(phone)).status).toBe(202);
        h.clock.advance(31_000);
      }
      const fourth = await webSend(phone);
      expectContract(fourth, sendWebDeletionOtp, 429);
      expect(fourth.body.error.code).toBe('otp_rate_limited');
    }
  });

  it('schedules the deletion with the code and records it as from the web', async () => {
    const me = await h.signIn(PHONE);
    const sent = await webSend(PHONE);
    const res = await h.call('POST', '/web/privacy/delete', {
      body: {
        phone: PHONE,
        otpRequestId: sent.body.otpRequestId,
        code: h.sender.lastCodeFor(PHONE),
      },
      headers: { origin: WEB },
    });
    expectContract(res, requestWebDeletion, 202);
    expect(res.body).toMatchObject({ status: 'scheduled', scheduledFor: DAY_30 });
    expect((await h.call('GET', '/me', { token: me.tokens.accessToken })).status).toBe(401);
    const [audit] = await h.db.select().from(schema.auditLog);
    expect(audit?.details).toMatchObject({ surface: 'web', reason: 'user' });
  });

  it('refuses a wrong code, an app code, and any code for a number with no account', async () => {
    const me = await h.signIn(PHONE);
    const sent = await webSend(PHONE);
    const code = h.sender.lastCodeFor(PHONE)!;
    const wrong = await h.call('POST', '/web/privacy/delete', {
      body: {
        phone: PHONE,
        otpRequestId: sent.body.otpRequestId,
        code: code === '111111' ? '222222' : '111111',
      },
    });
    expectContract(wrong, requestWebDeletion, 400);
    expect(wrong.body.error.code).toBe('otp_invalid');

    // A delete code sent to the app's install can't be used on the web page.
    const proof = await deleteProof(me);
    const appCode = await h.call('POST', '/web/privacy/delete', {
      body: { phone: PHONE, ...proof },
    });
    expectContract(appCode, requestWebDeletion, 410);

    // No account: no code was sent, and even a matching guess schedules nothing.
    h.clock.advance(31_000);
    const none = await webSend(OTHER);
    const [row] = await h.db
      .select()
      .from(schema.otpRequests)
      .where(eq(schema.otpRequests.id, none.body.otpRequestId));
    expect(row?.installId).toBeNull();
    expect(await h.db.select().from(schema.privacyRequests)).toHaveLength(0);
  });

  it('extra fields are refused', async () => {
    const res = await h.call('POST', '/web/privacy/delete/otp', {
      body: { phone: PHONE, deviceId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f' },
    });
    expectContract(res, sendWebDeletionOtp, 400);
  });

  it('allows the browser call only from https://paisaroll.com', async () => {
    const preflight = (origin: string) =>
      h.app.request('/web/privacy/delete/otp', {
        method: 'OPTIONS',
        headers: {
          origin,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type',
        },
      });
    const ok = await preflight(WEB);
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe(WEB);
    expect(ok.headers.get('access-control-allow-methods')).toContain('POST');
    const evil = await preflight('https://evil.example');
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
    const sent = await webSend(OTHER);
    expect(sent.headers.get('access-control-allow-origin')).toBe(WEB);
    // App routes don't answer CORS at all.
    const app = await h.call('GET', '/me', { headers: { origin: WEB } });
    expect(app.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('requestDeletion hook (WS6: under 18 on an existing account)', () => {
  it('schedules the deletion in its own transaction and records the reason', async () => {
    const me = await h.signIn(PHONE);
    const row = await requestDeletion(h.deps, me.user.id, 'under_18');
    expect(row).toMatchObject({ status: 'scheduled', scheduledFor: DAY_30 });
    expect((await h.call('GET', '/me', { token: me.tokens.accessToken })).status).toBe(401);
    const [audit] = await h.db.select().from(schema.auditLog);
    expect(audit?.details).toMatchObject({ surface: 'system', reason: 'under_18' });
    // Idempotent.
    const again = await requestDeletion(h.deps, me.user.id, 'under_18');
    expect(again.id).toBe(row.id);
  });
});
