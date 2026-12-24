import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  checkProductionSettings,
  EnvError,
  readAdminConfig,
  readApiConfig,
  readJobsConfig,
  readWorkerConfig,
} from '../../src/core/env';
import { TEST_ENV } from '../support/config';

// Third-party settings the owner adds after the first deploy (D14). Staging starts without them;
// production refuses to start, naming each one missing and never a value.
const MSG91 = {
  MSG91_AUTH_KEY: 'msg91-auth-key-value',
  MSG91_TEMPLATE_ID: '6500aa00bb11cc22dd33ee44',
  MSG91_TEMPLATE_N05: '6500aa00bb11cc22dd33ee55',
  SMS_APP_HASH: 'AbCdEfGhIjK',
};
const SENTRY = { SENTRY_DSN: 'https://abc@o1.ingest.sentry.io/1' };
const IAP = '/projects/123456789/global/backendServices/987654321';
const WORKER = {
  TASKS_WORKER_URL: 'https://worker-abc-el.a.run.app',
  TASKS_INVOKER_SA: 'tasks-invoker@paisaroll-prod.iam.gserviceaccount.com',
};

const api = (env: Record<string, string>) => readApiConfig({ ...TEST_ENV, ...env });
const jobs = (env: Record<string, string>) =>
  readJobsConfig({
    APP_ENV: 'prod',
    PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
    PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
    ...env,
  });
const admin = (env: Record<string, string>) =>
  readAdminConfig({
    APP_ENV: 'prod',
    PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
    PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
    IAP_AUDIENCE: IAP,
    ...env,
  });
const worker = (env: Record<string, string>) =>
  readWorkerConfig({ APP_ENV: 'prod', ...WORKER, ...env });

function failure(fn: () => void) {
  try {
    fn();
  } catch (err) {
    return err as Error;
  }
  throw new Error('expected a failure');
}

describe('settings production cannot start without', () => {
  it('api: MSG91 key, OTP and N05 templates, SMS app hash and Sentry DSN', () => {
    const err = failure(() => checkProductionSettings('api', api({ APP_ENV: 'prod' })));
    expect(err).toBeInstanceOf(EnvError);
    for (const name of [...Object.keys(MSG91), 'SENTRY_DSN']) expect(err.message).toContain(name);
    expect(() =>
      checkProductionSettings('api', api({ APP_ENV: 'prod', ...MSG91, ...SENTRY })),
    ).not.toThrow();
  });

  it('jobs: MSG91 key, N05 template and Sentry DSN', () => {
    const err = failure(() => checkProductionSettings('jobs', jobs({})));
    for (const name of ['MSG91_AUTH_KEY', 'MSG91_TEMPLATE_N05', 'SENTRY_DSN']) {
      expect(err.message).toContain(name);
    }
    expect(err.message).not.toContain('MSG91_TEMPLATE_ID');
    expect(() =>
      checkProductionSettings(
        'jobs',
        jobs({ MSG91_AUTH_KEY: MSG91.MSG91_AUTH_KEY, MSG91_TEMPLATE_N05: '65', ...SENTRY }),
      ),
    ).not.toThrow();
  });

  it('admin-api and worker: Sentry DSN', () => {
    expect(failure(() => checkProductionSettings('admin', admin({}))).message).toContain(
      'SENTRY_DSN',
    );
    expect(failure(() => checkProductionSettings('worker', worker({}))).message).toContain(
      'SENTRY_DSN',
    );
    expect(() => checkProductionSettings('admin', admin(SENTRY))).not.toThrow();
    expect(() => checkProductionSettings('worker', worker(SENTRY))).not.toThrow();
  });

  it("counts Secret Manager's UNSET placeholder and an empty value as missing", () => {
    const err = failure(() =>
      checkProductionSettings(
        'api',
        api({ APP_ENV: 'prod', ...MSG91, MSG91_AUTH_KEY: 'UNSET', SMS_APP_HASH: '', ...SENTRY }),
      ),
    );
    expect(err.message).toContain('MSG91_AUTH_KEY');
    expect(err.message).toContain('SMS_APP_HASH');
    expect(err.message).not.toContain('SENTRY_DSN');
  });

  it('names settings, never values', () => {
    const err = failure(() =>
      checkProductionSettings('api', api({ APP_ENV: 'prod', ...MSG91, MSG91_AUTH_KEY: '' })),
    );
    for (const value of Object.values(MSG91).slice(1)) expect(err.message).not.toContain(value);
  });

  it('lets staging, local and test start without them', () => {
    for (const appEnv of ['staging', 'local', 'test']) {
      expect(() => checkProductionSettings('api', api({ APP_ENV: appEnv }))).not.toThrow();
    }
    expect(() => checkProductionSettings('jobs', jobs({ APP_ENV: 'staging' }))).not.toThrow();
  });
});

const apiRoot = fileURLToPath(new URL('../..', import.meta.url));

// These start the real entry point from source, so tsx finds and compiles about 500 modules each
// time: 1.4 s of CPU alone, over vitest's 5 s when other suites share the cores. The built bundle
// starts in under 0.2 s. A process that really hangs is still killed here, and fails the test.
const START_LIMIT_MS = 30_000;

describe('each entry point refuses to start in production without them', () => {
  const base = {
    PATH: process.env.PATH ?? '',
    APP_ENV: 'prod',
    PHONE_HMAC_KEY: TEST_ENV.PHONE_HMAC_KEY,
    PHONE_ENCRYPTION_KEY: TEST_ENV.PHONE_ENCRYPTION_KEY,
    DB_HOST: '127.0.0.1',
    DB_NAME: 'none',
    DB_USER: 'none',
    DB_PASSWORD: 'none',
    DB_SSL: 'disable',
  };
  const cases: [string, string[], Record<string, string>, string][] = [
    [
      'api',
      ['src/entrypoints/server.ts'],
      { JWT_SIGNING_KEY: TEST_ENV.JWT_SIGNING_KEY, OTP_HMAC_KEY: TEST_ENV.OTP_HMAC_KEY },
      'MSG91_TEMPLATE_ID',
    ],
    ['admin-api', ['src/entrypoints/admin.ts'], { IAP_AUDIENCE: IAP }, 'SENTRY_DSN'],
    ['worker', ['src/entrypoints/worker.ts'], WORKER, 'SENTRY_DSN'],
    ['jobs', ['src/entrypoints/jobs.ts', 'coins'], {}, 'MSG91_TEMPLATE_N05'],
  ];

  it.each(cases)(
    '%s exits 1 with a CRITICAL line naming the missing settings',
    (_, args, env, name) => {
      const res = spawnSync(`${apiRoot}node_modules/.bin/tsx`, args, {
        cwd: apiRoot,
        env: { ...base, ...env },
        encoding: 'utf8',
        timeout: START_LIMIT_MS,
      });
      expect(res.status).toBe(1);
      const line = res.stderr.split('\n').find((l) => l.includes('CRITICAL'));
      expect(line).toBeDefined();
      expect(line).toContain(name);
      expect(line).toContain('prod');
    },
    START_LIMIT_MS + 5_000,
  );
});
