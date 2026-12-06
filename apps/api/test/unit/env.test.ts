import { describe, expect, it } from 'vitest';
import { EnvError, readApiConfig } from '../../src/core/env';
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

describe('test adapters', () => {
  it('cannot be built for production config', () => {
    expect(() => new TestOtpSender('prod')).toThrow(/refused/);
    expect(() => new TestOtpSender('staging')).toThrow(/refused/);
    expect(() => new TestAttestationVerifier('prod')).toThrow(/refused/);
    expect(() => new TestAttestationVerifier('staging')).toThrow(/refused/);
    expect(() => new TestOtpSender('local')).not.toThrow();
  });
});
