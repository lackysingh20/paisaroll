import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/core/clock';
import type { Db } from '../../src/core/db';
import { buildDeps, buildJobDeps } from '../../src/core/deps';
import { readApiConfig, readJobsConfig } from '../../src/core/env';
import { createLogger } from '../../src/core/logger';
import { TEST_ENV } from '../support/config';

/**
 * The test clock (journey-coverage.md "What the backend needs"): a whole-day offset so end-to-end
 * runs can reach salary day or a missed day. Test adapters only, like the OTP test numbers.
 */
const logger = createLogger({ level: 'fatal', service: 'test', env: 'test' });
const db = {} as Db;

describe('TEST_CLOCK_OFFSET_DAYS', () => {
  it('is off unless set', () => {
    expect(readApiConfig({ ...TEST_ENV }).testClockOffsetDays).toBeNull();
    expect(readJobsConfig({ ...TEST_ENV }).testClockOffsetDays).toBeNull();
    // Like every optional setting here, empty means unset (Compose passes empty values).
    expect(
      readApiConfig({ ...TEST_ENV, TEST_CLOCK_OFFSET_DAYS: '' }).testClockOffsetDays,
    ).toBeNull();
  });

  it('reads whole days from 0 to 366 with test adapters, for the api and the jobs', () => {
    for (const days of ['0', '1', '30', '366']) {
      const env = { ...TEST_ENV, TEST_CLOCK_OFFSET_DAYS: days };
      expect(readApiConfig(env).testClockOffsetDays).toBe(Number(days));
      expect(readJobsConfig(env).testClockOffsetDays).toBe(Number(days));
    }
  });

  it('refuses anything else', () => {
    for (const days of ['-1', '367', '1.5', '2d', ' 3']) {
      const env = { ...TEST_ENV, TEST_CLOCK_OFFSET_DAYS: days };
      expect(() => readApiConfig(env)).toThrow(/TEST_CLOCK_OFFSET_DAYS/);
      expect(() => readJobsConfig(env)).toThrow(/TEST_CLOCK_OFFSET_DAYS/);
    }
  });

  it('is refused with live providers, so never in staging or prod', () => {
    const env = { ...TEST_ENV, TEST_CLOCK_OFFSET_DAYS: '5' };
    expect(() => readApiConfig({ ...env, EXTERNAL_PROVIDERS: 'live' })).toThrow(
      /TEST_CLOCK_OFFSET_DAYS/,
    );
    expect(() => readJobsConfig({ ...env, EXTERNAL_PROVIDERS: 'live' })).toThrow(
      /TEST_CLOCK_OFFSET_DAYS/,
    );
    for (const appEnv of ['staging', 'prod']) {
      expect(() => readApiConfig({ ...env, APP_ENV: appEnv, EXTERNAL_PROVIDERS: 'live' })).toThrow(
        /TEST_CLOCK_OFFSET_DAYS/,
      );
      expect(() => readJobsConfig({ ...env, APP_ENV: appEnv, EXTERNAL_PROVIDERS: 'live' })).toThrow(
        /TEST_CLOCK_OFFSET_DAYS/,
      );
    }
  });

  it('moves the api’s and the jobs’ clock by the offset', () => {
    const env = { ...TEST_ENV, TEST_CLOCK_OFFSET_DAYS: '3' };
    const before = Date.now();
    const api = buildDeps({ config: readApiConfig(env), db, logger })
      .clock.now()
      .getTime();
    const jobs = buildJobDeps({ config: readJobsConfig(env), db, logger })
      .clock.now()
      .getTime();
    const after = Date.now();
    for (const t of [api, jobs]) {
      expect(t).toBeGreaterThanOrEqual(before + 3 * DAY_MS);
      expect(t).toBeLessThanOrEqual(after + 3 * DAY_MS);
    }
  });

  it('leaves the real clock alone when unset', () => {
    const before = Date.now();
    const t = buildDeps({ config: readApiConfig({ ...TEST_ENV }), db, logger }).clock.now();
    expect(t.getTime()).toBeGreaterThanOrEqual(before);
    expect(t.getTime()).toBeLessThanOrEqual(Date.now());
  });
});
