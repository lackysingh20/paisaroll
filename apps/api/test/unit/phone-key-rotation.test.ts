/** ADR 0201: during a rotation every service that reads phone numbers accepts the old key too. */
import { createDb } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { createPhoneCipher } from '../../src/core/crypto';
import { buildAdminDeps, buildDeps, buildJobDeps } from '../../src/core/deps';
import { readAdminConfig, readApiConfig, readJobsConfig } from '../../src/core/env';
import { createLogger } from '../../src/core/logger';
import { logCapture, TEST_ENV } from '../support/config';

const NEW = 'n'.repeat(64);
const PHONE = '+919811110001';
const env = {
  ...TEST_ENV,
  PHONE_ENCRYPTION_KEY: NEW,
  PHONE_ENCRYPTION_KEY_PREVIOUS: TEST_ENV.PHONE_ENCRYPTION_KEY,
  IAP_AUDIENCE: '/projects/1/global/backendServices/2',
};
const { db } = createDb({ host: '127.0.0.1', port: 1, database: 'none', user: 'none' });
const logger = createLogger({
  level: 'silent',
  service: 'api',
  env: 'test',
  destination: logCapture().stream,
});
const old = createPhoneCipher(TEST_ENV.PHONE_ENCRYPTION_KEY).encrypt(PHONE);

const ciphers = {
  api: () => buildDeps({ config: readApiConfig(env), db, logger }).phoneCipher,
  jobs: () => buildJobDeps({ config: readJobsConfig(env), db, logger }).phoneCipher,
  'admin-api': () => buildAdminDeps({ config: readAdminConfig(env), db, logger }).phoneCipher,
};

describe.each(Object.entries(ciphers))('%s with PHONE_ENCRYPTION_KEY_PREVIOUS', (_name, cipher) => {
  it('reads numbers under the old key and writes under the new one', () => {
    expect(cipher().decrypt(old)).toBe(PHONE);
    expect(createPhoneCipher(NEW).decrypt(cipher().encrypt(PHONE))).toBe(PHONE);
  });
});

describe('PHONE_ENCRYPTION_KEY_PREVIOUS', () => {
  it('is optional, and refused when too short to be a key', () => {
    expect(readApiConfig(TEST_ENV).keys.phoneEncryptionPrevious).toBeUndefined();
    expect(() => readApiConfig({ ...env, PHONE_ENCRYPTION_KEY_PREVIOUS: 'short' })).toThrow(
      /PHONE_ENCRYPTION_KEY_PREVIOUS/,
    );
  });
});
