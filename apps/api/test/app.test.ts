import { HealthResponse } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { createAdminApp, createWorkerApp } from '../src/app';
import { readDbConfig, readPort } from '../src/core/env';
import { isJobName, JOB_NAMES } from '../src/jobs/registry';
import { offlineApp } from './support/config';

describe.each([
  ['api', offlineApp],
  ['admin-api', createAdminApp],
  ['worker', createWorkerApp],
])('%s', (name, create) => {
  it('answers GET /health with the contract shape', async () => {
    const res = await create().request('/health');
    expect(res.status).toBe(200);
    expect(HealthResponse.parse(await res.json())).toEqual({ status: 'ok' });
  });

  it('has no /healthz', async () => {
    const res = await create().request('/healthz');
    expect(res.status).toBe(404);
    // The api returns its request id in every error (WS2 brief, M1 step 2).
    const requestId = name === 'api' ? { requestId: expect.any(String) } : {};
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

  it('reads the database settings infra provides', () => {
    const config = readDbConfig({
      DB_HOST: '10.0.0.3',
      DB_NAME: 'paisaroll',
      DB_USER: 'api',
      DB_PASSWORD: 'local-only',
      DB_SSL: 'require',
      DB_POOL_MAX: '8',
    });
    expect(config).toMatchObject({
      host: '10.0.0.3',
      port: 5432,
      max: 8,
      ssl: { rejectUnauthorized: false },
    });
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
