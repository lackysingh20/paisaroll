import {
  changePhone,
  getMe,
  listConsents,
  listDevices,
  registerPushToken,
  setConsent,
  updateMe,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { DOC_VERSION, expectContract, useHarness } from '../support/harness';

const h = useHarness();
const PHONE = '+919876543210';
const NEW_PHONE = '+919811112222';

describe('GET/PATCH /me', () => {
  it('returns the signed-in user', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('GET', '/me', { token: me.tokens.accessToken });
    expectContract(res, getMe, 200);
    expect(res.body).toMatchObject({
      id: me.user.id,
      phoneMasked: '+91 ••••• ••210',
      onboarding: { quizCompleted: false, trackerSetUp: false },
    });
  });

  it('updates name and email, and clears the email with null', async () => {
    const me = await h.signIn(PHONE);
    const named = await h.call('PATCH', '/me', {
      token: me.tokens.accessToken,
      body: { name: 'Asha  Rao', email: 'asha@example.in' },
    });
    expectContract(named, updateMe, 200);
    expect(named.body).toMatchObject({ name: 'Asha Rao', email: 'asha@example.in' });
    const cleared = await h.call('PATCH', '/me', {
      token: me.tokens.accessToken,
      body: { email: null },
    });
    expect(cleared.body).toMatchObject({ name: 'Asha Rao', email: null });
  });

  it('rejects names outside 2–50 letters and spaces, and bad emails', async () => {
    const me = await h.signIn(PHONE);
    for (const body of [
      { name: 'A' },
      { name: 'x'.repeat(51) },
      { name: 'Asha1' },
      { email: 'not-an-email' },
    ]) {
      expectContract(
        await h.call('PATCH', '/me', { token: me.tokens.accessToken, body }),
        updateMe,
        400,
      );
    }
  });
});

describe('POST /me/phone', () => {
  async function phoneChangeCode(token: string, deviceId: string, phone = NEW_PHONE) {
    const sent = await h.sendOtp(phone, deviceId, { purpose: 'phone_change' }, token);
    expect(sent.status).toBe(202);
    return { otpRequestId: sent.body.otpRequestId as string, code: h.sender.lastCodeFor(phone)! };
  }

  it('changes the number with a fresh code sent to the new number', async () => {
    const me = await h.signIn(PHONE);
    const proof = await phoneChangeCode(me.tokens.accessToken, me.deviceId);
    const res = await h.call('POST', '/me/phone', {
      token: me.tokens.accessToken,
      body: { ...proof, phone: NEW_PHONE },
    });
    expectContract(res, changePhone, 200);
    expect(res.body.phoneMasked).toBe('+91 ••••• ••222');
    // Signing in with the new number finds the same account.
    h.clock.advance(31_000);
    const again = await h.signIn(NEW_PHONE, { consents: [] });
    expect(again.user.id).toBe(me.user.id);
  });

  it('refuses a number that belongs to another account', async () => {
    await h.signIn(NEW_PHONE);
    const me = await h.signIn(PHONE);
    const proof = await phoneChangeCode(me.tokens.accessToken, me.deviceId);
    const res = await h.call('POST', '/me/phone', {
      token: me.tokens.accessToken,
      body: { ...proof, phone: NEW_PHONE },
    });
    expectContract(res, changePhone, 409);
    expect(res.body.error.code).toBe('phone_in_use');
  });

  it('refuses a login code, a wrong code and a used code', async () => {
    const me = await h.signIn(PHONE);
    const login = await h.sendOtp(NEW_PHONE, me.deviceId);
    const loginProof = {
      otpRequestId: login.body.otpRequestId,
      code: h.sender.lastCodeFor(NEW_PHONE)!,
    };
    expectContract(
      await h.call('POST', '/me/phone', {
        token: me.tokens.accessToken,
        body: { ...loginProof, phone: NEW_PHONE },
      }),
      changePhone,
      410,
    );

    h.clock.advance(31_000);
    const proof = await phoneChangeCode(me.tokens.accessToken, me.deviceId);
    const wrong = await h.call('POST', '/me/phone', {
      token: me.tokens.accessToken,
      body: { ...proof, code: proof.code === '000000' ? '111111' : '000000', phone: NEW_PHONE },
    });
    expectContract(wrong, changePhone, 400);
    expect(wrong.body.error.code).toBe('otp_invalid');
    expect(
      (
        await h.call('POST', '/me/phone', {
          token: me.tokens.accessToken,
          body: { ...proof, phone: NEW_PHONE },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await h.call('POST', '/me/phone', {
          token: me.tokens.accessToken,
          body: { ...proof, phone: NEW_PHONE },
        })
      ).status,
    ).toBe(400);
  });
});

describe('consents', () => {
  it('lists the current state of each consent answered', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('GET', '/consents', { token: me.tokens.accessToken });
    expectContract(res, listConsents, 200);
    expect(
      res.body.consents
        .map((c: { type: string; status: string }) => `${c.type}:${c.status}`)
        .sort(),
    ).toEqual(['account_updates:granted', 'terms_privacy:granted']);
  });

  it('gives and withdraws marketing, each change a new ledger row', async () => {
    const me = await h.signIn(PHONE);
    const granted = await h.call('PUT', '/consents/marketing', {
      token: me.tokens.accessToken,
      body: { status: 'granted', documentVersion: DOC_VERSION },
    });
    expectContract(granted, setConsent, 200);
    expect(granted.body).toMatchObject({ type: 'marketing', status: 'granted' });
    h.clock.advance(1000);
    const withdrawn = await h.call('PUT', '/consents/marketing', {
      token: me.tokens.accessToken,
      body: { status: 'withdrawn', documentVersion: DOC_VERSION },
    });
    expect(withdrawn.body.status).toBe('withdrawn');
    const list = await h.call('GET', '/consents', { token: me.tokens.accessToken });
    expect(list.body.consents.find((c: { type: string }) => c.type === 'marketing').status).toBe(
      'withdrawn',
    );
    const ledger = await h.db.select().from(schema.consents);
    expect(ledger.filter((r) => r.type === 'marketing').map((r) => r.status)).toEqual([
      'granted',
      'withdrawn',
    ]);
  });

  it('withdrawing account updates is as easy as giving it', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('PUT', '/consents/account_updates', {
      token: me.tokens.accessToken,
      body: { status: 'withdrawn', documentVersion: DOC_VERSION },
    });
    expect(res.status).toBe(200);
  });

  it('refuses changes that belong elsewhere', async () => {
    const me = await h.signIn(PHONE);
    const put = (type: string, status: string, documentVersion = DOC_VERSION) =>
      h.call('PUT', `/consents/${type}`, {
        token: me.tokens.accessToken,
        body: { status, documentVersion },
      });
    for (const [type, status] of [
      ['terms_privacy', 'withdrawn'],
      ['statement_processing', 'granted'],
      ['credit_bureau', 'granted'],
      ['lender_sharing', 'granted'],
    ] as const) {
      const res = await put(type, status);
      expectContract(res, setConsent, 409);
      expect(res.body.error.code).toBe('consent_not_changeable');
    }
    const outdated = await put('marketing', 'granted', '2025-01-01');
    expectContract(outdated, setConsent, 409);
    expect(outdated.body.error.code).toBe('consent_version_outdated');
    expectContract(await put('not_a_type', 'granted'), setConsent, 400);
  });
});

describe('consent types added in pass 2', () => {
  it('gives and withdraws reminders, analytics and parser_improvement, recording the context', async () => {
    const me = await h.signIn(PHONE);
    for (const type of ['reminders', 'analytics', 'parser_improvement']) {
      const granted = await h.call('PUT', `/consents/${type}`, {
        token: me.tokens.accessToken,
        body: { status: 'granted', documentVersion: DOC_VERSION, locale: 'hi' },
      });
      expectContract(granted, setConsent, 200);
      expect(granted.body).toMatchObject({ type, status: 'granted', documentVersion: DOC_VERSION });
      h.clock.advance(1000);
      const withdrawn = await h.call('PUT', `/consents/${type}`, {
        token: me.tokens.accessToken,
        body: { status: 'withdrawn', documentVersion: DOC_VERSION },
      });
      expect(withdrawn.body.status).toBe('withdrawn');
      const rows = await h.db.select().from(schema.consents);
      const mine = rows.filter((r) => r.type === type);
      expect(mine.map((r) => [r.status, r.locale, r.actor, r.surface])).toEqual([
        ['granted', 'hi', 'user', 'app'],
        ['withdrawn', 'en', 'user', 'app'],
      ]);
      expect(mine.every((r) => r.installId === me.deviceId && r.requestId)).toBe(true);
    }
  });

  it('answers 503 config_unavailable when a type has no published notice', async () => {
    const me = await h.signIn(PHONE);
    await h.pool.query(
      `update app_config set values = values - 'consent.analytics.version' where version = 1`,
    );
    const res = await h.call('PUT', '/consents/analytics', {
      token: me.tokens.accessToken,
      body: { status: 'granted', documentVersion: DOC_VERSION },
    });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('config_unavailable');
  });
});

describe('devices', () => {
  it('lists the installs that signed in, with the active one marked', async () => {
    const first = await h.signIn(PHONE, { platform: 'ios' });
    const second = await h.signIn(PHONE, { consents: [] });
    const res = await h.call('GET', '/devices', { token: second.tokens.accessToken });
    expectContract(res, listDevices, 200);
    expect(res.body.devices).toHaveLength(2);
    const byId = new Map(res.body.devices.map((d: { deviceId: string }) => [d.deviceId, d]));
    expect(byId.get(first.deviceId)).toMatchObject({ platform: 'ios', active: false });
    expect(byId.get(second.deviceId)).toMatchObject({ platform: 'android', active: true });
  });

  it('saves the push token on the caller’s device', async () => {
    const me = await h.signIn(PHONE);
    const res = await h.call('PUT', '/devices/push-token', {
      token: me.tokens.accessToken,
      body: { expoPushToken: 'ExponentPushToken[abc]' },
    });
    expectContract(res, registerPushToken, 204);
    const [device] = await h.db.select().from(schema.devices);
    expect(device?.expoPushToken).toBe('ExponentPushToken[abc]');
  });
});
