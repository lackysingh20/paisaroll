import { describe, expect, it } from 'vitest';
import { useHarness } from '../support/harness';

const h = useHarness();

/** The request line of the last request to `route`. */
const requestLine = (route: string) =>
  h.logs.lines
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .filter((l) => l.message === 'request' && l.route === route)
    .at(-1);

/**
 * T3 (iOS nightly 51100444821): a 400 on POST /auth/otp/verify couldn't be told apart, a wrong
 * code from a malformed body, because the request line had no outcome code. It has one now: the
 * stable `code` of the error answered, never anything that was sent.
 */
describe('the request log line', () => {
  it('carries the error code a failing request was answered with', async () => {
    const me = await h.signIn('+919876543210', { attestation: 'pass' });
    const res = await h.call('POST', '/auth/otp/verify', {
      body: {
        otpRequestId: me.user.id,
        phone: '+919876543210',
        code: '123456',
        device: { deviceId: me.deviceId, platform: 'android', appVersion: '1' },
        consents: [],
      },
    });
    expect(requestLine('/auth/otp/verify')).toMatchObject({
      status: res.status,
      code: res.body.error.code,
    });
  });

  it('carries invalid_request for a body the contract refuses', async () => {
    const res = await h.call('POST', '/auth/otp/verify', { body: { code: 'x' } });
    expect(res.status).toBe(400);
    expect(requestLine('/auth/otp/verify')).toMatchObject({ status: 400, code: 'invalid_request' });
  });

  it('has no code when the request succeeds', async () => {
    const me = await h.signIn('+919876543210', { attestation: 'pass' });
    await h.call('GET', '/me', { token: me.tokens.accessToken });
    expect(requestLine('/me')).not.toHaveProperty('code');
  });
});
