import { createDb } from '@paisaroll/db';
import { createApp } from '../../src/app';
import { buildDeps, buildJobDeps } from '../../src/core/deps';
import { createLogger } from '../../src/core/logger';
import { TestOtpSender } from '../../src/modules/auth/otp-sender';
import { TestAttestationVerifier } from '../../src/modules/devices/attestation';
import { FakeClock, logCapture, testConfig, testJobsConfig } from '../support/config';

/**
 * The scale database is made as if it were 22:00 IST on 31 December 2026: every salary day has an
 * open cycle, and the next night's cycle close (1 January) is the busiest of the month.
 */
export const SEEDED_AT = '2026-12-31T16:30:00.000Z';
export const CYCLE_CLOSE_AT = '2026-12-31T18:40:00.000Z'; // 00:10 IST, 1 January 2027

/** Local databases only: these scripts write and drop at will. */
export function databaseUrl(): string {
  const url = process.env.PERF_DATABASE_URL ?? '';
  const host = url && new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error('Set PERF_DATABASE_URL to a throwaway Postgres on localhost');
  }
  return url;
}

/** The api's own deps and app on the scale database, at a fixed time. */
export function connect(at = SEEDED_AT, max = 4) {
  const { db, pool } = createDb({ connectionString: databaseUrl(), max });
  const clock = new FakeClock(at);
  const logger = createLogger({
    level: 'error',
    service: 'perf',
    env: 'test',
    destination: logCapture().stream,
  });
  const deps = buildDeps({
    config: testConfig(),
    db,
    logger,
    clock,
    otpSender: new TestOtpSender('test'),
    attestation: new TestAttestationVerifier('test'),
  });
  const jobDeps = buildJobDeps({ config: testJobsConfig(), db, logger, clock });
  return { db, pool, clock, deps, jobDeps, app: createApp(deps) };
}
