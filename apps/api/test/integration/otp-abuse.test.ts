import { describe, expect, it } from 'vitest';
import { AUTH_LIMITS, OTP_POLICY } from '../../src/core/policy';
import { useHarness, uuid } from '../support/harness';

/**
 * One attacker, many numbers; and the moments between two codes (auth-sessions.md §2.1, §2.4, §2.5).
 * otp.test.ts has each limit on its own, otp-limits-shared.test.ts the limits routes share.
 */
const h = useHarness();
const PHONE = '+919876543210';
const IP = '198.51.100.7';
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const number = (i: number) => `+91960000${String(i).padStart(4, '0')}`;
type Extra = Record<string, unknown>;
const appSend = (phone: string, deviceId: string, extra: Extra = {}, xff?: string) =>
  h.call('POST', '/auth/otp/send', {
    body: { phone, deviceId, ...extra },
    ...(xff ? { ip: xff } : {}),
  });
const webSend = (phone: string, ip?: string) =>
  h.call('POST', '/web/privacy/delete/otp', { body: { phone }, ...(ip ? { ip } : {}) });
const seen = (res: { status: number; body: { error?: { code: string } } }) =>
  res.body.error?.code ?? res.status;

describe('one device cycling through numbers', () => {
  const { limit } = AUTH_LIMITS.otpSendPerDevice;

  it('stops at its daily limit, whichever address and channel it uses', async () => {
    const device = uuid();
    for (let i = 0; i < limit; i++) {
      expect(seen(await appSend(number(i), device, {}, `198.51.100.${i + 1}`))).toBe(202);
    }
    expect(seen(await appSend(number(limit), device, {}, '198.51.100.99'))).toBe('rate_limited');
    expect(seen(await appSend(number(0), device, { channel: 'whatsapp' }))).toBe('rate_limited');
    expect(h.sender.sent).toHaveLength(limit);
    // The next IST day starts it again.
    h.clock.set('2026-12-06T18:30:00.000Z');
    expect(seen(await appSend(number(limit), device))).toBe(202);
  });

  it('refused sends use up the device’s allowance too, so it can’t probe for free', async () => {
    const device = uuid();
    for (let i = 0; i < limit; i++) await appSend(PHONE, device); // one sent, the rest too soon
    expect(h.sender.sent).toHaveLength(1);
    expect(seen(await appSend(number(1), device))).toBe('rate_limited');
  });
});

describe('one address cycling through numbers', () => {
  const { limit } = AUTH_LIMITS.otpSendPerIp;

  it('a new install id each time doesn’t help, nor does a made-up X-Forwarded-For', async () => {
    for (let i = 0; i < limit; i++) {
      // The load balancer appends the real address; everything before it is the caller's own text.
      expect(seen(await appSend(number(i), uuid(), {}, `203.0.113.${i % 250}, ${IP}`))).toBe(202);
    }
    expect(seen(await appSend(number(limit), uuid(), {}, `203.0.113.251, ${IP}`))).toBe(
      'rate_limited',
    );
    expect(seen(await webSend(number(limit), `8.8.8.8, ${IP}`))).toBe('rate_limited');
    expect(h.sender.sent).toHaveLength(limit);
  });

  it('guessing one code at each of many numbers stops at the check limit', async () => {
    const checks = AUTH_LIMITS.verifyPerIp.limit;
    const guess = (i: number) =>
      h.call('POST', '/web/privacy/delete', {
        body: { phone: number(i), otpRequestId: uuid(), code: '123456' },
        ip: IP,
      });
    for (let i = 0; i < checks; i++) expect(seen(await guess(i))).toBe('otp_expired');
    expect(seen(await guess(checks))).toBe('rate_limited');
  });
});

describe('the web deletion code', () => {
  it('cycling numbers sends no message to a number with no account, and answers alike', async () => {
    await h.signIn(PHONE);
    h.clock.advance(11 * MINUTE);
    h.sender.sent.length = 0;
    const answers: Awaited<ReturnType<typeof webSend>>[] = [];
    for (let i = 0; i < 5; i++) answers.push(await webSend(number(i)));
    answers.push(await webSend(PHONE));
    const shape = ({ status, body }: (typeof answers)[number]) => ({
      status,
      ...body,
      otpRequestId: typeof body.otpRequestId,
    });
    expect(new Set(answers.map((a) => JSON.stringify(shape(a)))).size).toBe(1);
    expect(h.sender.sent.map((m) => m.phone)).toEqual([PHONE]);
  });

  it('three wrong codes lock a number, whether or not it has an account', async () => {
    await h.signIn(PHONE);
    h.clock.advance(11 * MINUTE);
    for (const phone of [PHONE, number(1)]) {
      const sent = await webSend(phone);
      const real = h.sender.lastCodeFor(phone);
      const wrong = real === '000000' ? '000001' : '000000';
      const outcomes: (string | number)[] = [];
      for (let i = 0; i < 4; i++) {
        const body = { phone, otpRequestId: sent.body.otpRequestId, code: wrong };
        outcomes.push(seen(await h.call('POST', '/web/privacy/delete', { body })));
      }
      expect(outcomes).toEqual(['otp_invalid', 'otp_invalid', 'otp_locked', 'otp_locked']);
    }
  });
});

describe('resend timing', () => {
  it('the 30 seconds belong to the number: another phone or the web page waits too', async () => {
    expect(seen(await appSend(PHONE, uuid()))).toBe(202);
    h.clock.advance(OTP_POLICY.resendAfterMs - SECOND);
    for (const res of [await appSend(PHONE, uuid()), await webSend(PHONE)]) {
      expect(seen(res)).toBe('otp_resend_too_soon');
      expect(res.headers.get('retry-after')).toBe('1');
    }
    h.clock.advance(SECOND);
    expect(seen(await webSend(PHONE))).toBe(202);
  });

  it('a refused resend doesn’t start the wait again', async () => {
    await appSend(PHONE, uuid());
    for (let i = 0; i < 5; i++) {
      h.clock.advance(5 * SECOND);
      expect(seen(await appSend(PHONE, uuid()))).toBe('otp_resend_too_soon');
    }
    h.clock.advance(5 * SECOND);
    expect(seen(await appSend(PHONE, uuid()))).toBe(202);
  });

  it('a send the provider failed still starts the wait', async () => {
    h.sender.failNext();
    expect(seen(await appSend(PHONE, uuid()))).toBe('otp_send_failed');
    expect(seen(await appSend(PHONE, uuid()))).toBe('otp_resend_too_soon');
  });

  it('the wait holds over IST midnight', async () => {
    h.clock.set('2026-12-06T18:29:50.000Z'); // 23:59:50 IST
    expect(seen(await appSend(PHONE, uuid()))).toBe(202);
    h.clock.advance(15 * SECOND);
    const early = await appSend(PHONE, uuid());
    expect(seen(early)).toBe('otp_resend_too_soon');
    expect(early.headers.get('retry-after')).toBe('15');
    h.clock.advance(15 * SECOND);
    expect(seen(await appSend(PHONE, uuid()))).toBe(202);
  });

  it('3 in 10 minutes holds over IST midnight, when only the daily count starts again', async () => {
    h.clock.set('2026-12-06T18:27:00.000Z'); // 23:57 IST
    for (let i = 0; i < 3; i++) {
      expect(seen(await appSend(PHONE, uuid()))).toBe(202);
      h.clock.advance(MINUTE);
    }
    h.clock.advance(MINUTE); // 00:01 IST
    const fourth = await appSend(PHONE, uuid());
    expect(seen(fourth)).toBe('otp_rate_limited');
    expect(fourth.headers.get('retry-after')).toBe(String(6 * 60));
    // From 00:07 the first has left the window, and the new day has all 5 of its sends.
    h.clock.advance(6 * MINUTE);
    for (let i = 0; i < OTP_POLICY.sendsPerIstDay; i++) {
      expect(seen(await appSend(PHONE, uuid()))).toBe(202);
      h.clock.advance(4 * MINUTE);
    }
    expect(seen(await appSend(PHONE, uuid()))).toBe('otp_rate_limited');
  });

  it('WhatsApp is still offered from the 3rd send when midnight falls between', async () => {
    h.clock.set('2026-12-06T18:28:30.000Z'); // 23:58:30 IST
    for (let i = 0; i < 2; i++) {
      expect(seen(await appSend(PHONE, uuid()))).toBe(202);
      h.clock.advance(MINUTE);
    }
    expect(seen(await appSend(PHONE, uuid(), { channel: 'whatsapp' }))).toBe(202);
  });
});
