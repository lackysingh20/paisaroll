import { describe, expect, it } from 'vitest';
import { createRouter, onError, requestContext } from '../../src/core/http';
import { createLogger } from '../../src/core/logger';
import { logCapture, offlineApp } from '../support/config';

/**
 * Answers carry personal data, and a phone's or a browser's HTTP cache is an unencrypted copy of
 * them (security.md §8). So every answer says `no-store`, unless its route chose otherwise.
 */
describe('Cache-Control', () => {
  it.each([
    ['an answer', '/health', 200],
    ['a route that does not exist', '/nope', 404],
    ['a refused sign-in', '/me', 401],
  ])('is no-store on %s', async (_what, path, status) => {
    const res = await offlineApp().request(path);
    expect(res.status).toBe(status);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  function app() {
    const logger = createLogger({
      level: 'silent',
      service: 'test',
      env: 'test',
      destination: logCapture().stream,
    });
    const router = createRouter();
    router.use('*', requestContext(logger));
    router.onError(onError(logger));
    return router;
  }

  it('is no-store on an unexpected error', async () => {
    const router = app();
    router.get('/boom', () => {
      throw new Error('boom');
    });
    const res = await router.request('/boom');
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('keeps what a public route sets, such as GET /config', async () => {
    const router = app();
    router.get('/public', (c) => {
      c.header('Cache-Control', 'public, max-age=300');
      return c.json({});
    });
    const res = await router.request('/public');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
  });
});
