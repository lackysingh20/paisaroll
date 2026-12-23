import {
  ErrorResponse,
  sendOtp as sendOtpRoute,
  verifyOtp as verifyOtpRoute,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { clearOtpLockout } from '../../src/modules/auth/otp-service';
import { expectContract, REQUIRED_CONSENTS, useHarness, uuid } from '../support/harness';

const h = useHarness();
const PHONE = '+919876543210';
const MIN = 60_000;

async function verify(otpRequestId: string, code: string, deviceId: string, phone = PHONE) {
  return h.call('POST', '/auth/otp/verify', {
    body: {
      otpRequestId,
      phone,
      code,
      device: { deviceId, platform: 'android', appVersion: '1.0.0' },
      consents: REQUIRED_CONSENTS,
      ageConfirmed: true,
    },
  });
}

const wrongCode = (code: string) => (code === '000000' ? '000001' : '000000');

describe('POST /auth/otp/send', () => {
  it('sends a 6-digit code valid for 5 minutes, resend after 30 s', async () => {
    const res = await h.sendOtp(PHONE, uuid());
    expectContract(res, sendOtpRoute, 202);
    expect(res.body).toMatchObject({
      channel: 'sms',
      expiresInSeconds: 300,
      resendAfterSeconds: 30,
    });
    expect(h.sender.lastCodeFor(PHONE)).toMatch(/^\d{6}$/);
  });

  it('stores only a hash of the code and of the number', async () => {
    const res = await h.sendOtp(PHONE, uuid());
    const [row] = await h.db.select().from(schema.otpRequests);
    const code = h.sender.lastCodeFor(PHONE)!;
    expect(row!.id).toBe(res.body.otpRequestId);
    expect(row!.codeHash.includes(Buffer.from(code))).toBe(false);
    expect(row!.phoneHmac.includes(Buffer.from('9876543210'))).toBe(false);
    expect(row!.expiresAt.getTime() - row!.createdAt.getTime()).toBe(5 * MIN);
  });

  it('answers the same whether or not the number has an account', async () => {
    const existing = '+919811111111';
    await h.signIn(existing);
    const a = await h.sendOtp(existing, uuid());
    const b = await h.sendOtp('+919822222222', uuid());
    expect(a.status).toBe(b.status);
    expect(Object.keys(a.body).sort()).toEqual(Object.keys(b.body).sort());
    expect({ ...a.body, otpRequestId: 'x' }).toEqual({ ...b.body, otpRequestId: 'x' });
  });

  it('refuses a resend before 30 seconds, allows it at 30', async () => {
    const device = uuid();
    await h.sendOtp(PHONE, device);
    h.clock.advance(29_999);
    const early = await h.sendOtp(PHONE, device);
    expectContract(early, sendOtpRoute, 429);
    expect(early.body.error.code).toBe('otp_resend_too_soon');
    expect(early.headers.get('retry-after')).toBe('1');
    h.clock.advance(1);
    expect((await h.sendOtp(PHONE, device)).status).toBe(202);
  });

  it('allows 3 sends in 10 minutes; the 4th waits until the oldest leaves the window', async () => {
    const device = uuid();
    for (let i = 0; i < 3; i++) {
      expect((await h.sendOtp(PHONE, device)).status).toBe(202);
      h.clock.advance(MIN);
    }
    const fourth = await h.sendOtp(PHONE, device);
    expectContract(fourth, sendOtpRoute, 429);
    expect(fourth.body.error.code).toBe('otp_rate_limited');
    expect(fourth.headers.get('retry-after')).toBe(String(7 * 60));
    h.clock.advance(7 * MIN - 1);
    expect((await h.sendOtp(PHONE, device)).status).toBe(429);
    h.clock.advance(1);
    expect((await h.sendOtp(PHONE, device)).status).toBe(202);
  });

  it('words the limits as PRD §5.2 says (conflict-log 107 K2)', async () => {
    const device = uuid();
    h.clock.set('2026-12-06T08:00:00.000Z'); // 13:30 IST
    for (let i = 0; i < 3; i++) {
      expect((await h.sendOtp(PHONE, device)).status).toBe(202);
      h.clock.advance(MIN);
    }
    const windowed = await h.sendOtp(PHONE, device);
    expect(windowed.body.error.message).toBe(
      "You've asked for a few codes already. Try again in 7 minutes.",
    );
    h.clock.advance(11 * MIN);
    for (let i = 0; i < 2; i++) {
      expect((await h.sendOtp(PHONE, device)).status).toBe(202);
      h.clock.advance(11 * MIN);
    }
    const daily = await h.sendOtp(PHONE, device);
    expect(daily.body.error.code).toBe('otp_rate_limited');
    expect(daily.body.error.message).toBe('Try again tomorrow, or contact support.');
  });

  it('allows 5 sends per IST day; the 6th waits for IST midnight, which resets the count', async () => {
    const device = uuid();
    h.clock.set('2026-12-06T08:00:00.000Z'); // 13:30 IST
    for (let i = 0; i < 5; i++) {
      expect((await h.sendOtp(PHONE, device)).status).toBe(202);
      h.clock.advance(11 * MIN);
    }
    const sixth = await h.sendOtp(PHONE, device);
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('otp_rate_limited');
    h.clock.set('2026-12-06T18:29:59.000Z'); // 23:59:59 IST
    expect((await h.sendOtp(PHONE, device)).status).toBe(429);
    h.clock.set('2026-12-06T18:30:00.000Z'); // 00:00 IST
    expect((await h.sendOtp(PHONE, device)).status).toBe(202);
  });

  it('offers WhatsApp from the 3rd send in the window, counted against the same limits', async () => {
    const device = uuid();
    const first = await h.sendOtp(PHONE, device, { channel: 'whatsapp' });
    expectContract(first, sendOtpRoute, 400);
    expect(first.body.error.code).toBe('whatsapp_not_available');
    await h.sendOtp(PHONE, device);
    h.clock.advance(31_000);
    expect((await h.sendOtp(PHONE, device, { channel: 'whatsapp' })).body.error.code).toBe(
      'whatsapp_not_available',
    );
    await h.sendOtp(PHONE, device);
    h.clock.advance(31_000);
    const third = await h.sendOtp(PHONE, device, { channel: 'whatsapp' });
    expect(third.status).toBe(202);
    expect(third.body.channel).toBe('whatsapp');
    expect(h.sender.sent.at(-1)?.channel).toBe('whatsapp');
    h.clock.advance(31_000);
    expect((await h.sendOtp(PHONE, device, { channel: 'whatsapp' })).status).toBe(429);
  });

  it('returns 503 when the provider fails, and the failed send still counts', async () => {
    const device = uuid();
    h.sender.failNext();
    const failed = await h.sendOtp(PHONE, device);
    expect(failed.status).toBe(503);
    expect(ErrorResponse.parse(failed.body).error.code).toBe('otp_send_failed');
    h.clock.advance(10_000);
    expect((await h.sendOtp(PHONE, device)).body.error.code).toBe('otp_resend_too_soon');
  });

  it('needs a signed-in user for purposes other than login', async () => {
    for (const purpose of ['export', 'delete', 'phone_change']) {
      const res = await h.sendOtp(PHONE, uuid(), { purpose });
      expectContract(res, sendOtpRoute, 401);
    }
  });

  it('sends export and delete codes only to the account number, phone-change codes only to a new one', async () => {
    const me = await h.signIn(PHONE);
    const token = me.tokens.accessToken;
    expect(
      (await h.sendOtp('+919800000001', me.deviceId, { purpose: 'export' }, token)).body.error.code,
    ).toBe('phone_mismatch');
    expect(
      (await h.sendOtp(PHONE, me.deviceId, { purpose: 'phone_change' }, token)).body.error.code,
    ).toBe('same_phone');
    expect((await h.sendOtp(PHONE, me.deviceId, { purpose: 'export' }, token)).status).toBe(202);
  });

  it('limits sends per device (10 an IST day) across numbers', async () => {
    const device = uuid();
    for (let i = 0; i < 10; i++) {
      expect((await h.sendOtp(`+91980000${String(i).padStart(4, '0')}`, device)).status).toBe(202);
    }
    const eleventh = await h.sendOtp('+919800009999', device);
    expectContract(eleventh, sendOtpRoute, 429);
    expect(eleventh.body.error.code).toBe('rate_limited');
  });

  it('limits sends per IP (60 an hour) across devices and numbers', async () => {
    for (let i = 0; i < 60; i++) {
      expect(
        (
          await h.call('POST', '/auth/otp/send', {
            body: { phone: `+91970000${String(i).padStart(4, '0')}`, deviceId: uuid() },
            ip: '198.51.100.7',
          })
        ).status,
      ).toBe(202);
    }
    const over = await h.call('POST', '/auth/otp/send', {
      body: { phone: '+919700009999', deviceId: uuid() },
      ip: '198.51.100.7',
    });
    expect(over.status).toBe(429);
    const otherIp = await h.call('POST', '/auth/otp/send', {
      body: { phone: '+919700009999', deviceId: uuid() },
      ip: '198.51.100.8',
    });
    expect(otherIp.status).toBe(202);
  });

  it('rejects numbers that are not Indian mobiles', async () => {
    for (const phone of ['+915876543210', '9876543210', '+91987654321', '+14155550100']) {
      expectContract(await h.sendOtp(phone, uuid()), sendOtpRoute, 400);
    }
  });
});

describe('POST /auth/otp/verify: code rules', () => {
  it('works once', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    expect((await verify(sent.body.otpRequestId, code, device)).status).toBe(200);
    const again = await verify(sent.body.otpRequestId, code, device);
    expectContract(again, verifyOtpRoute, 410);
    expect(again.body.error.code).toBe('otp_expired');
  });

  it('expires at 5 minutes', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    h.clock.advance(5 * MIN);
    expect((await verify(sent.body.otpRequestId, code, device)).body.error.code).toBe(
      'otp_expired',
    );
  });

  it('is still valid 1 ms before 5 minutes', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    h.clock.advance(5 * MIN - 1);
    expect((await verify(sent.body.otpRequestId, code, device)).status).toBe(200);
  });

  it('stops working once a newer code is sent', async () => {
    const device = uuid();
    const first = await h.sendOtp(PHONE, device);
    const firstCode = h.sender.lastCodeFor(PHONE)!;
    h.clock.advance(31_000);
    await h.sendOtp(PHONE, device);
    expect((await verify(first.body.otpRequestId, firstCode, device)).body.error.code).toBe(
      'otp_expired',
    );
  });

  it('must be verified from the install that asked for it, for the same number', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    expect((await verify(sent.body.otpRequestId, code, uuid())).body.error.code).toBe(
      'otp_expired',
    );
    expect(
      (await verify(sent.body.otpRequestId, code, device, '+919800000001')).body.error.code,
    ).toBe('otp_expired');
  });

  it('says how a wrong code went, and locks the number on the 3rd wrong code for 15 minutes', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    for (let i = 0; i < 2; i++) {
      const wrong = await verify(sent.body.otpRequestId, wrongCode(code), device);
      expectContract(wrong, verifyOtpRoute, 400);
      expect(wrong.body.error.code).toBe('otp_invalid');
    }
    const third = await verify(sent.body.otpRequestId, wrongCode(code), device);
    expectContract(third, verifyOtpRoute, 423);
    expect(third.body.error).toMatchObject({
      code: 'otp_locked',
      message: 'Too many tries. Try again in 15 minutes.',
    });
    expect(third.headers.get('retry-after')).toBe('900');

    // Locked: even the right code and new sends are refused.
    expect((await verify(sent.body.otpRequestId, code, device)).status).toBe(423);
    expect((await h.sendOtp(PHONE, device)).status).toBe(423);

    h.clock.advance(15 * MIN - 1000);
    expect((await h.sendOtp(PHONE, device)).status).toBe(423);
    h.clock.advance(1000);
    const fresh = await h.sendOtp(PHONE, device);
    expect(fresh.status).toBe(202);
    expect(
      (await verify(fresh.body.otpRequestId, h.sender.lastCodeFor(PHONE)!, device)).status,
    ).toBe(200);
  });

  it('support unlock (clearOtpLockout) clears the lock and the wrong-code count behind it', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    for (let i = 0; i < 3; i++) await verify(sent.body.otpRequestId, wrongCode(code), device);
    expect((await h.sendOtp(PHONE, device)).status).toBe(423);

    const phoneHmac = h.deps.phoneHash(PHONE);
    await h.db.transaction((tx) => clearOtpLockout(tx, phoneHmac, h.clock.now()));
    h.clock.advance(31_000); // the resend wait still applies
    const fresh = await h.sendOtp(PHONE, device);
    expect(fresh.status).toBe(202);
    // One wrong code after the unlock is a first try, not a fresh lock.
    const wrong = await verify(
      fresh.body.otpRequestId,
      wrongCode(h.sender.lastCodeFor(PHONE)!),
      device,
    );
    expect(wrong.body.error).toMatchObject({ code: 'otp_invalid', attemptsLeft: 2 });
    expect(
      (await verify(fresh.body.otpRequestId, h.sender.lastCodeFor(PHONE)!, device)).status,
    ).toBe(200);
  });

  it('tells the app the tries left and the wait, in the body as well as Retry-After', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    const code = h.sender.lastCodeFor(PHONE)!;
    const first = await verify(sent.body.otpRequestId, wrongCode(code), device);
    expect(first.body.error).toMatchObject({ code: 'otp_invalid', attemptsLeft: 2 });
    expect(first.body.error.retryAfterSeconds).toBeUndefined();
    const second = await verify(sent.body.otpRequestId, wrongCode(code), device);
    expect(second.body.error).toMatchObject({ code: 'otp_invalid', attemptsLeft: 1 });
    const third = await verify(sent.body.otpRequestId, wrongCode(code), device);
    expectContract(third, verifyOtpRoute, 423);
    expect(third.body.error).toMatchObject({ code: 'otp_locked', retryAfterSeconds: 900 });
    expect(third.body.error.attemptsLeft).toBeUndefined();

    h.clock.advance(15 * MIN);
    await h.sendOtp(PHONE, device);
    h.clock.advance(10_500);
    const early = await h.sendOtp(PHONE, device);
    expect(early.body.error).toMatchObject({ code: 'otp_resend_too_soon', retryAfterSeconds: 20 });
    expect(early.headers.get('retry-after')).toBe('20');
  });

  it('keeps counting wrong codes across a fresh code', async () => {
    const device = uuid();
    const first = await h.sendOtp(PHONE, device);
    const firstCode = h.sender.lastCodeFor(PHONE)!;
    await verify(first.body.otpRequestId, wrongCode(firstCode), device);
    await verify(first.body.otpRequestId, wrongCode(firstCode), device);
    h.clock.advance(31_000);
    const second = await h.sendOtp(PHONE, device);
    const secondCode = h.sender.lastCodeFor(PHONE)!;
    expect((await verify(second.body.otpRequestId, wrongCode(secondCode), device)).status).toBe(
      423,
    );
  });

  it('forgets wrong codes after a correct one', async () => {
    const device = uuid();
    const first = await h.sendOtp(PHONE, device);
    const firstCode = h.sender.lastCodeFor(PHONE)!;
    await verify(first.body.otpRequestId, wrongCode(firstCode), device);
    await verify(first.body.otpRequestId, wrongCode(firstCode), device);
    expect((await verify(first.body.otpRequestId, firstCode, device)).status).toBe(200);
    h.clock.advance(31_000);
    const second = await h.sendOtp(PHONE, device);
    const secondCode = h.sender.lastCodeFor(PHONE)!;
    expect((await verify(second.body.otpRequestId, wrongCode(secondCode), device)).status).toBe(
      400,
    );
  });

  it('limits verify calls per device (10 in 10 minutes)', async () => {
    const device = uuid();
    const sent = await h.sendOtp(PHONE, device);
    for (let i = 0; i < 10; i++) {
      await verify(uuid(), '123456', device);
    }
    const over = await verify(sent.body.otpRequestId, h.sender.lastCodeFor(PHONE)!, device);
    expectContract(over, verifyOtpRoute, 429);
    expect(over.body.error.code).toBe('rate_limited');
  });
});
