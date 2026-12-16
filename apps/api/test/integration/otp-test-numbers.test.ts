import { verifyOtp as verifyOtpRoute } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { expectContract, REQUIRED_CONSENTS, useHarness, uuid } from '../support/harness';

// testing.md §6: listed test numbers get a fixed code so end-to-end and load tests can sign in.
const LISTED = '+919000000001';
const OTHER = '+919876543210';
const CODE = '246810';

const h = useHarness({ env: { OTP_TEST_NUMBERS: LISTED, OTP_TEST_CODE: CODE } });

function verify(otpRequestId: string, phone: string, code: string, deviceId: string) {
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

describe('OTP test numbers', () => {
  it('a listed number signs in with the fixed code', async () => {
    const deviceId = uuid();
    const sent = await h.sendOtp(LISTED, deviceId);
    expect(sent.status).toBe(202);
    expect(h.sender.lastCodeFor(LISTED)).toBe(CODE);

    const res = await verify(sent.body.otpRequestId, LISTED, CODE, deviceId);
    expectContract(res, verifyOtpRoute, 200);
  });

  it('any other number still gets a random code', async () => {
    const codes = new Set<string>();
    for (const phone of [OTHER, '+919811111111', '+919822222222']) {
      await h.sendOtp(phone, uuid());
      codes.add(h.sender.lastCodeFor(phone)!);
    }
    // Three random 6-digit codes all equal to the fixed one: about 1 in 10^18.
    expect([...codes]).not.toEqual([CODE]);
  });

  it('keeps the usual limits for a listed number', async () => {
    await h.sendOtp(LISTED, uuid());
    const again = await h.sendOtp(LISTED, uuid());
    expect(again.status).toBe(429);
  });
});
