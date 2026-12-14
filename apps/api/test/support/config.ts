import { createDb } from '@paisaroll/db';
import { Writable } from 'node:stream';
import { createApp } from '../../src/app';
import type { Clock } from '../../src/core/clock';
import { buildDeps } from '../../src/core/deps';
import { readApiConfig, readJobsConfig } from '../../src/core/env';
import { createLogger } from '../../src/core/logger';
import { TestOtpSender } from '../../src/modules/auth/otp-sender';
import { TestAttestationVerifier } from '../../src/modules/devices/attestation';

/** Throwaway keys for tests only. */
export const TEST_ENV = {
  APP_ENV: 'test',
  LOG_LEVEL: 'info',
  GCP_PROJECT_ID: 'paisaroll-test',
  JWT_SIGNING_KEY: 'jwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwtjwt1',
  PHONE_HMAC_KEY: 'hmachmachmachmachmachmachmachmachmachmachmachmachmachmachmachm1',
  PHONE_ENCRYPTION_KEY: 'encencencencencencencencencencencencencencencencencencencencenc1',
  OTP_HMAC_KEY: 'otpotpotpotpotpotpotpotpotpotpotpotpotpotpotpotpotpotpotpotpotp1',
} as const;

export function testConfig(overrides: Record<string, string> = {}) {
  return readApiConfig({ ...TEST_ENV, ...overrides });
}

/** The scheduled jobs' config from the same test env. */
export function testJobsConfig() {
  return readJobsConfig(TEST_ENV);
}

/** A clock tests move by hand. Starts at 10:00 IST on 6 Dec 2026. */
export class FakeClock implements Clock {
  private t: number;
  constructor(start = '2026-12-06T04:30:00.000Z') {
    this.t = Date.parse(start);
  }
  now() {
    return new Date(this.t);
  }
  advance(ms: number) {
    this.t += ms;
  }
  set(iso: string) {
    this.t = Date.parse(iso);
  }
}

/** Collects every log line written, for redaction tests. */
export function logCapture() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, done) {
      lines.push(...chunk.toString().split('\n').filter(Boolean));
      done();
    },
  });
  return { lines, stream };
}

/** An app whose database is never reached (for routes that don't touch it). */
export function offlineApp() {
  const config = testConfig();
  const { db } = createDb({ host: '127.0.0.1', port: 1, database: 'none', user: 'none' });
  const logger = createLogger({
    level: 'silent',
    service: 'api',
    env: 'test',
    destination: logCapture().stream,
  });
  return createApp(
    buildDeps({
      config,
      db,
      logger,
      otpSender: new TestOtpSender('test'),
      attestation: new TestAttestationVerifier('test'),
    }),
  );
}
