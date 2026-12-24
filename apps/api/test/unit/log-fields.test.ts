import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/core/logger';
import { logCapture } from '../support/config';

/**
 * observability.md §2.3: the fields that never reach a log line, even if someone passes a whole
 * row or a request body to the logger by mistake.
 */
const DOCUMENTED = [
  ...['authorization', 'accessToken', 'refreshToken', 'otp', 'code', 'phone', 'name', 'email'],
  ...['password', 'fileName', 'description', 'narration', 'note', 'goalName', 'billName'],
  ...['pushToken', 'salary'],
];

/** Every money field of the api: each property of the app and console contracts named `…Paise`. */
const MONEY = ['openapi.json', 'admin-openapi.json'].flatMap((file) => {
  const url = new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url);
  return [...readFileSync(url, 'utf8').matchAll(/"(\w*Paise)":/g)].map((m) => m[1]!);
});

function written(fields: Record<string, unknown>): string {
  const { lines, stream } = logCapture();
  const logger = createLogger({ level: 'info', service: 'api', env: 'test', destination: stream });
  logger.info(fields, 'test');
  return lines.join('\n');
}

describe('fields that are never logged (observability §2.3)', () => {
  it('finds the money fields of the contracts', () => {
    expect(new Set(MONEY).size).toBeGreaterThan(20);
    expect(MONEY).toContain('salaryPaise');
  });

  it.each([...new Set([...DOCUMENTED, ...MONEY])])('%s', (field) => {
    expect(written({ body: { [field]: 'SECRET-1234567' } })).not.toContain('1234567');
    // `code` at the top level is the outcome code, such as "otp_locked".
    if (field !== 'code') {
      expect(written({ [field]: 'SECRET-1234567' })).not.toContain('1234567');
    }
  });

  it('money deeper in what was passed, and in a list', () => {
    const line = written({
      body: { plan: { rollPaise: 1234567 }, rows: [{ amountPaise: 7654321 }] },
    });
    expect(line).not.toMatch(/1234567|7654321/);
  });

  it('keeps the fields we chose', () => {
    const line = written({ code: 'otp_sent', user_id: 'u-1', status: 200, duration_ms: 3 });
    expect(JSON.parse(line)).toMatchObject({
      code: 'otp_sent',
      user_id: 'u-1',
      status: 200,
      duration_ms: 3,
    });
  });
});
