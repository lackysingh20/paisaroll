import { describe, expect, it } from 'vitest';
import { UpdateMeRequest } from '../src/routes/account';
import { VerifyOtpRequest } from '../src/routes/auth';

// The name rule widens SH-BRD §4.3's letters-and-spaces rule (conflict-log 69).
describe('UpdateMeRequest.name', () => {
  it.each(["D'Souza", 'D’Souza', 'R.K. Sharma', 'Mary-Ann', 'Lacky Singh', 'José', 'राहुल', 'Al'])(
    'accepts %s',
    (name) => {
      expect(UpdateMeRequest.safeParse({ name }).success).toBe(true);
    },
  );

  it.each(['A', ' Lacky', '.RK', 'Lacky1', 'x@y', 'a'.repeat(51)])('refuses %s', (name) => {
    expect(UpdateMeRequest.safeParse({ name }).success).toBe(false);
  });
});

describe('VerifyOtpRequest', () => {
  const base = {
    otpRequestId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
    phone: '+919876543210',
    code: '123456',
    device: {
      deviceId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
      platform: 'android',
      appVersion: '1.0.0',
    },
    consents: [{ type: 'terms_privacy', documentVersion: '1.0' }],
  };

  it('accepts the 18+ tick only as true', () => {
    expect(VerifyOtpRequest.safeParse({ ...base, ageConfirmed: true }).success).toBe(true);
    expect(VerifyOtpRequest.safeParse({ ...base, ageConfirmed: false }).success).toBe(false);
  });

  it('defaults the consent locale to English', () => {
    const parsed = VerifyOtpRequest.parse(base);
    expect(parsed.consents[0]?.locale).toBe('en');
  });
});
