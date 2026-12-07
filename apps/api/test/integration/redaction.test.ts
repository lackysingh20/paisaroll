import { describe, expect, it } from 'vitest';
import { useHarness } from '../support/harness';

const h = useHarness();

/** Master plan §8: no phone number, OTP, token, email, name or IP in any log line. */
describe('log lines written during sign-in', () => {
  it('contain no personal data or secrets', async () => {
    const phone = '+919876543210';
    const ip = '198.51.100.23';
    const me = await h.signIn(phone, { attestation: 'pass' });
    const code = h.sender.sent[0]!.code;
    await h.call('PATCH', '/me', {
      token: me.tokens.accessToken,
      body: { name: 'Asha Rao', email: 'asha@example.in' },
      ip,
    });
    const refreshed = await h.call('POST', '/auth/refresh', {
      body: { refreshToken: me.tokens.refreshToken, deviceId: me.deviceId },
      ip,
    });
    // A failing request too: errors must not echo what was sent.
    await h.call('POST', '/auth/otp/verify', {
      body: {
        otpRequestId: me.user.id,
        phone,
        code: '123456',
        device: { deviceId: me.deviceId, platform: 'android', appVersion: '1' },
        consents: [],
      },
      ip,
    });

    const log = h.logs.lines.join('\n');
    expect(h.logs.lines.length).toBeGreaterThan(5);
    const forbidden = [
      phone,
      '9876543210',
      code,
      me.tokens.accessToken,
      me.tokens.refreshToken,
      refreshed.body.accessToken,
      refreshed.body.refreshToken,
      'Asha',
      'asha@example.in',
      ip,
      '203.0.113.10',
    ];
    for (const secret of forbidden) expect(log).not.toContain(secret);
  });

  it('carry the fields Cloud Logging needs, including the request id returned to the app', async () => {
    const res = await h.call('GET', '/me', {
      headers: {
        'x-request-id': 'req-abcdef12',
        traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
      },
    });
    expect(res.body.error.requestId).toBe('req-abcdef12');
    expect(res.headers.get('x-request-id')).toBe('req-abcdef12');
    const line = JSON.parse(h.logs.lines.at(-1)!);
    expect(line).toMatchObject({
      severity: 'INFO',
      message: 'request',
      request_id: 'req-abcdef12',
      route: '/me',
      status: 401,
      'logging.googleapis.com/trace':
        'projects/paisaroll-test/traces/4bf92f3577b34da6a3ce929d0e0e4736',
    });
  });
});
