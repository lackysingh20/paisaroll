import { describe, expect, it } from 'vitest';
import { istDayStart, windowStart } from '../../src/core/clock';
import { clientIpFrom, parseTrace } from '../../src/core/http';
import { createLogger, logContext } from '../../src/core/logger';
import { logCapture } from '../support/config';

describe('clientIpFrom', () => {
  it('takes the hop the load balancer appended, not what the client sent', () => {
    expect(clientIpFrom('203.0.113.10, 35.191.0.1')).toBe('203.0.113.10');
    expect(clientIpFrom('6.6.6.6, 203.0.113.10, 35.191.0.1')).toBe('203.0.113.10');
    expect(clientIpFrom('2001:db8::1, 35.191.0.1')).toBe('2001:db8::1');
    expect(clientIpFrom('203.0.113.10')).toBe('203.0.113.10');
    expect(clientIpFrom('not-an-ip, 35.191.0.1')).toBeNull();
    expect(clientIpFrom(undefined)).toBeNull();
  });
});

describe('parseTrace', () => {
  it('reads W3C traceparent first', () => {
    expect(
      parseTrace({
        traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
        cloudTrace: '11111111111111111111111111111111/1;o=1',
      }),
    ).toEqual({ traceId: '4bf92f3577b34da6a3ce929d0e0e4736', spanId: '00f067aa0ba902b7' });
  });

  it("falls back to Google's X-Cloud-Trace-Context (decimal span id)", () => {
    expect(parseTrace({ cloudTrace: '105445aa7843bc8bf206b12000100000/255;o=1' })).toEqual({
      traceId: '105445aa7843bc8bf206b12000100000',
      spanId: '00000000000000ff',
    });
    expect(parseTrace({ cloudTrace: 'garbage' })).toEqual({});
  });
});

describe('IST days and windows', () => {
  it('starts the day at midnight Asia/Kolkata (18:30 UTC)', () => {
    expect(istDayStart(new Date('2026-12-06T18:29:59.999Z')).toISOString()).toBe(
      '2026-12-05T18:30:00.000Z',
    );
    expect(istDayStart(new Date('2026-12-06T18:30:00.000Z')).toISOString()).toBe(
      '2026-12-06T18:30:00.000Z',
    );
  });

  it('aligns fixed windows to the epoch', () => {
    expect(windowStart(new Date('2026-12-06T10:09:59Z'), 10 * 60_000).toISOString()).toBe(
      '2026-12-06T10:00:00.000Z',
    );
  });
});

describe('logger', () => {
  it('writes Cloud Logging fields with trace correlation', () => {
    const { lines, stream } = logCapture();
    const logger = createLogger({
      level: 'info',
      service: 'api',
      env: 'test',
      gcpProjectId: 'proj',
      destination: stream,
    });
    logContext.run(
      { requestId: 'req-12345678', traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), userId: 'u-1' },
      () => {
        logger.warn({ code: 'otp_locked' }, 'number locked');
      },
    );
    const line = JSON.parse(lines[0]!);
    expect(line).toMatchObject({
      severity: 'WARNING',
      message: 'number locked',
      service: 'api',
      env: 'test',
      code: 'otp_locked',
      request_id: 'req-12345678',
      user_id: 'u-1',
      'logging.googleapis.com/trace': `projects/proj/traces/${'a'.repeat(32)}`,
      'logging.googleapis.com/spanId': 'b'.repeat(16),
    });
    expect(line.time).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('redacts personal data and secrets even when logged by mistake', () => {
    const { lines, stream } = logCapture();
    const logger = createLogger({
      level: 'info',
      service: 'api',
      env: 'test',
      destination: stream,
    });
    logger.info(
      {
        phone: '+919876543210',
        otp: '123456',
        refreshToken: 'r-token',
        email: 'a@b.in',
        name: 'Asha',
        ip: '203.0.113.10',
        body: { phone: '+919876543210', code: '123456', accessToken: 'a-token' },
      },
      'oops',
    );
    for (const secret of [
      '9876543210',
      '123456',
      'r-token',
      'a-token',
      'a@b.in',
      'Asha',
      '203.0.113.10',
    ]) {
      expect(lines[0]).not.toContain(secret);
    }
  });
});
