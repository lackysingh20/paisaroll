import { describe, expect, it } from 'vitest';
import {
  EnvError,
  readAdminConfig,
  readApiConfig,
  readFirstAdminEmail,
  readJobsConfig,
} from '../../src/core/env';
import { TestOtpSender } from '../../src/modules/auth/otp-sender';
import { TestAttestationVerifier } from '../../src/modules/devices/attestation';
import { TEST_ENV } from '../support/config';

describe('api config', () => {
  it('reads the env contract', () => {
    const config = readApiConfig({ ...TEST_ENV, K_REVISION: 'api-00042', MSG91_AUTH_KEY: 'UNSET' });
    expect(config.appEnv).toBe('test');
    expect(config.providers).toBe('test');
    expect(config.version).toBe('api-00042');
    // Third-party placeholders count as absent until the owner adds the real value.
    expect(config.msg91.authKey).toBeUndefined();
  });

  it('fails fast naming each bad setting, never its value', () => {
    const env = { ...TEST_ENV, APP_ENV: 'production', OTP_HMAC_KEY: 'short-secret-value' };
    const error = (() => {
      try {
        readApiConfig(env);
      } catch (err) {
        return err as Error;
      }
    })();
    expect(error).toBeInstanceOf(EnvError);
    expect(error?.message).toContain('APP_ENV');
    expect(error?.message).toContain('OTP_HMAC_KEY');
    expect(error?.message).not.toContain('short-secret-value');
  });

  it('requires every key', () => {
    for (const key of [
      'JWT_SIGNING_KEY',
      'PHONE_HMAC_KEY',
      'PHONE_ENCRYPTION_KEY',
      'OTP_HMAC_KEY',
    ]) {
      const env: Record<string, string> = { ...TEST_ENV };
      delete env[key];
      expect(() => readApiConfig(env)).toThrow(key);
    }
  });

  it('uses live providers in staging and prod by default', () => {
    expect(readApiConfig({ ...TEST_ENV, APP_ENV: 'staging' }).providers).toBe('live');
    expect(readApiConfig({ ...TEST_ENV, APP_ENV: 'prod' }).providers).toBe('live');
    expect(readApiConfig({ ...TEST_ENV, APP_ENV: 'local' }).providers).toBe('test');
  });

  it('refuses test adapters when APP_ENV is staging or prod', () => {
    for (const appEnv of ['staging', 'prod']) {
      expect(() =>
        readApiConfig({ ...TEST_ENV, APP_ENV: appEnv, EXTERNAL_PROVIDERS: 'test' }),
      ).toThrow(/test adapters are refused/);
    }
  });
});

describe('OTP test numbers (testing.md §6)', () => {
  const LISTED = { OTP_TEST_NUMBERS: '+919000000001, +919000000002', OTP_TEST_CODE: '246810' };

  it('has none unless both settings are given', () => {
    expect(readApiConfig({ ...TEST_ENV }).otpTest).toBeNull();
  });

  it('reads the list and the fixed code with test adapters', () => {
    const config = readApiConfig({ ...TEST_ENV, ...LISTED });
    expect(config.otpTest?.code).toBe('246810');
    expect([...(config.otpTest?.numbers ?? [])]).toEqual(['+919000000001', '+919000000002']);
  });

  it('is refused with live providers, so never in staging or prod', () => {
    expect(() => readApiConfig({ ...TEST_ENV, ...LISTED, EXTERNAL_PROVIDERS: 'live' })).toThrow(
      /OTP_TEST_NUMBERS/,
    );
    for (const appEnv of ['staging', 'prod']) {
      expect(() => readApiConfig({ ...TEST_ENV, ...LISTED, APP_ENV: appEnv })).toThrow(
        /OTP_TEST_NUMBERS/,
      );
    }
  });

  it('needs both settings, a 6-digit code and +91 numbers', () => {
    expect(() => readApiConfig({ ...TEST_ENV, OTP_TEST_NUMBERS: LISTED.OTP_TEST_NUMBERS })).toThrow(
      /OTP_TEST_CODE/,
    );
    expect(() => readApiConfig({ ...TEST_ENV, OTP_TEST_CODE: '246810' })).toThrow(
      /OTP_TEST_NUMBERS/,
    );
    expect(() => readApiConfig({ ...TEST_ENV, ...LISTED, OTP_TEST_CODE: '12345' })).toThrow(
      /OTP_TEST_CODE/,
    );
    expect(() =>
      readApiConfig({ ...TEST_ENV, ...LISTED, OTP_TEST_NUMBERS: '+919000000001,9000000002' }),
    ).toThrow(/OTP_TEST_NUMBERS/);
  });
});

describe('test adapters', () => {
  it('cannot be built for production config', () => {
    expect(() => new TestOtpSender('prod')).toThrow(/refused/);
    expect(() => new TestOtpSender('staging')).toThrow(/refused/);
    expect(() => new TestAttestationVerifier('prod')).toThrow(/refused/);
    expect(() => new TestAttestationVerifier('staging')).toThrow(/refused/);
    expect(() => new TestOtpSender('local')).not.toThrow();
  });
});

describe('admin-api and jobs config (Terraform secret_env.admin_api and .jobs)', () => {
  const IAP = '/projects/123456789/global/backendServices/987654321';
  const PHONE_KEYS = {
    APP_ENV: 'prod',
    PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
    PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
  };

  it('admin-api starts with only the phone keys and the IAP audience: no JWT or OTP key', () => {
    const config = readAdminConfig({ ...PHONE_KEYS, IAP_AUDIENCE: IAP, SENTRY_DSN: 'UNSET' });
    expect(config).toMatchObject({
      appEnv: 'prod',
      iapAudience: IAP,
      keys: {
        phoneHmac: TEST_ENV.PHONE_HMAC_KEY,
        phoneEncryption: TEST_ENV.PHONE_ENCRYPTION_KEY,
      },
    });
    expect(config.sentryDsn).toBeUndefined();
  });

  it('admin-api takes the exports bucket when Terraform sets it (A-05 retry), and starts without', () => {
    const env = { ...PHONE_KEYS, IAP_AUDIENCE: IAP };
    expect(readAdminConfig(env).exportsBucket).toBeUndefined();
    expect(readAdminConfig({ ...env, EXPORTS_BUCKET: 'exports' }).exportsBucket).toBe('exports');
  });

  it('admin-api refuses a missing or malformed IAP audience', () => {
    expect(() => readAdminConfig(PHONE_KEYS)).toThrow('IAP_AUDIENCE');
    expect(() => readAdminConfig({ ...PHONE_KEYS, IAP_AUDIENCE: 'admin.paisaroll.com' })).toThrow(
      'IAP_AUDIENCE',
    );
    for (const key of ['PHONE_HMAC_KEY', 'PHONE_ENCRYPTION_KEY']) {
      const env: Record<string, string> = { ...PHONE_KEYS, IAP_AUDIENCE: IAP };
      delete env[key];
      expect(() => readAdminConfig(env)).toThrow(key);
    }
  });

  it('jobs start with only the phone keys', () => {
    expect(readJobsConfig(PHONE_KEYS).keys).toEqual({
      phoneHmac: TEST_ENV.PHONE_HMAC_KEY,
      phoneEncryption: TEST_ENV.PHONE_ENCRYPTION_KEY,
    });
    expect(() => readJobsConfig({ APP_ENV: 'prod' })).toThrow('PHONE_HMAC_KEY');
  });
});

describe('first-admin bootstrap config (W-8)', () => {
  it('reads FIRST_ADMIN_EMAIL, and refuses one that is missing or not an email', () => {
    expect(readFirstAdminEmail({ FIRST_ADMIN_EMAIL: 'owner@example.com' })).toBe(
      'owner@example.com',
    );
    expect(() => readFirstAdminEmail({})).toThrow('FIRST_ADMIN_EMAIL');
    expect(() => readFirstAdminEmail({ FIRST_ADMIN_EMAIL: 'owner' })).toThrow('FIRST_ADMIN_EMAIL');
  });
});
