import { HealthResponse } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { createAdminApp, createWorkerApp } from '../src/app';
import { readDbConfig, readPort } from '../src/core/env';
import { isJobName, JOB_NAMES } from '../src/jobs/registry';
import { createLogger } from '../src/core/logger';
import { logCapture, offlineApp } from './support/config';

describe.each([
  ['api', offlineApp],
  [
    'admin-api',
    () =>
      createAdminApp({
        logger: createLogger({
          level: 'silent',
          service: 'admin-api',
          env: 'test',
          destination: logCapture().stream,
        }),
      }),
  ],
  [
    'worker',
    () =>
      createWorkerApp({
        logger: createLogger({
          level: 'silent',
          service: 'worker',
          env: 'test',
          destination: logCapture().stream,
        }),
        // /health needs no token; the token check itself is tested in unit/tasks-oidc.
        verifyTask: async () => {},
      }),
  ],
])('%s', (name, create) => {
  it('answers GET /health with the contract shape', async () => {
    const res = await create().request('/health');
    expect(res.status).toBe(200);
    expect(HealthResponse.parse(await res.json())).toEqual({ status: 'ok' });
  });

  it('has no /healthz', async () => {
    // The worker checks a token before routing; its test verifier accepts any.
    const res = await create().request('/healthz', { headers: { authorization: 'Bearer t' } });
    expect(res.status).toBe(404);
    // Every service returns its request id in every error (WS2 brief, M1 step 2; R-2; step 14).
    const requestId = { requestId: expect.any(String) };
    expect(await res.json()).toEqual({
      error: { code: 'not_found', message: 'Not found.', ...requestId },
    });
  });
});

describe('env', () => {
  it('defaults PORT to 8080', () => {
    expect(readPort({})).toBe(8080);
    expect(readPort({ PORT: '9000' })).toBe(9000);
  });

  const DB = { DB_HOST: '10.0.0.3', DB_NAME: 'paisaroll', DB_USER: 'api', DB_PASSWORD: 'p' };
  const CA = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';

  it('reads the database settings infra provides, verifying the server against its CA', () => {
    const config = readDbConfig({
      ...DB,
      DB_SSL: 'verify-full',
      DB_CA_CERT: CA,
      DB_SSL_SERVERNAME: 'abc123.asia-south1.sql.goog',
      DB_POOL_MAX: '8',
    });
    expect(config).toMatchObject({ host: '10.0.0.3', port: 5432, max: 8 });
    expect(config.ssl).toEqual({
      ca: CA,
      rejectUnauthorized: true,
      servername: 'abc123.asia-south1.sql.goog',
    });
  });

  it('verifies the server by default and needs the CA to do it', () => {
    expect(() => readDbConfig(DB)).toThrow(/DB_CA_CERT/);
    expect(readDbConfig({ ...DB, DB_CA_CERT: CA }).ssl).toEqual({
      ca: CA,
      rejectUnauthorized: true,
    });
    expect(() => readDbConfig({ ...DB, DB_CA_CERT: 'not a pem' })).toThrow(/DB_CA_CERT/);
  });

  it('never encrypts without verifying: "require" is refused', () => {
    expect(() => readDbConfig({ ...DB, DB_SSL: 'require', DB_CA_CERT: CA })).toThrow(/DB_SSL/);
  });

  it('turns TLS off only when asked (local compose)', () => {
    expect(readDbConfig({ ...DB, DB_SSL: 'disable' }).ssl).toBe(false);
  });

  it('refuses to start without a database password', () => {
    expect(() => readDbConfig({ DB_HOST: 'h', DB_NAME: 'n', DB_USER: 'u' })).toThrow();
  });
});

describe('jobs', () => {
  it('knows the scheduled jobs infra creates', () => {
    expect(JOB_NAMES).toHaveLength(9);
    expect(isJobName('notifications-dispatch')).toBe(true);
    expect(isJobName('cycle-close')).toBe(true);
    expect(isJobName('drop-tables')).toBe(false);
    expect(isJobName(undefined)).toBe(false);
  });
});
