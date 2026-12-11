import { createApiClient } from './client';
import { ApiError, TransportError, unwrap } from './errors';
import type { StoredSession } from './auth-fetch';

const BASE = 'https://api.test';

function client(handler: (req: Request) => Response, session: StoredSession | null) {
  const fetch = jest.fn(async (req: Request) => handler(req));
  const { api } = createApiClient({
    baseUrl: BASE,
    store: { load: async () => session, save: async () => undefined, clear: async () => undefined },
    getDeviceId: () => 'device-1',
    fetch,
    now: () => 0,
    onSignedOut: jest.fn(),
  });
  return { api, fetch };
}

const session: StoredSession = {
  accessToken: 'tok',
  accessExpiresAt: 3_600_000,
  refreshToken: 'r',
  userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
};

describe('createApiClient', () => {
  it('calls typed routes with the bearer token and returns typed data', async () => {
    const me = {
      id: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
      phoneMasked: '+91 ••••• ••210',
      name: null,
      email: null,
      referralCode: 'ASHA12',
      createdAt: '2026-12-05T18:30:00+05:30',
      onboarding: { quizCompleted: false, trackerSetUp: false },
    };
    const { api, fetch } = client(() => Response.json(me), session);
    const data = await unwrap(api.GET('/me'));
    expect(data.referralCode).toBe('ASHA12');
    const sent = fetch.mock.calls[0]![0];
    expect(sent.url).toBe(`${BASE}/me`);
    expect(sent.headers.get('Authorization')).toBe('Bearer tok');
  });

  it('turns the error shape into an ApiError with the server code and kind message', async () => {
    const { api } = client(
      () =>
        Response.json(
          { error: { code: 'otp_locked', message: 'Too many tries. Try again in 15 minutes.' } },
          { status: 423 },
        ),
      null,
    );
    const call = unwrap(
      api.POST('/auth/otp/send', {
        body: {
          phone: '+919876543210',
          purpose: 'login',
          channel: 'sms',
          deviceId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
        },
      }),
    );
    await expect(call).rejects.toEqual(
      expect.objectContaining({
        status: 423,
        code: 'otp_locked',
        message: 'Too many tries. Try again in 15 minutes.',
      }),
    );
    await expect(call).rejects.toBeInstanceOf(ApiError);
  });

  it('reports a missing connection as code "network"', async () => {
    // platformFetch turns a failure to reach the server into TransportError('network').
    const { api } = client(() => {
      throw new TransportError('network');
    }, null);
    await expect(unwrap(api.GET('/config'))).rejects.toEqual(
      expect.objectContaining({ code: 'network', status: 0 }),
    );
  });
});

describe('unwrap', () => {
  it('maps a timeout to code "timeout", not "network"', async () => {
    const { api } = client(() => {
      throw new TransportError('timeout');
    }, null);
    await expect(unwrap(api.GET('/config'))).rejects.toEqual(
      expect.objectContaining({ code: 'timeout', status: 0 }),
    );
  });

  it('keeps a bug as code "unknown" with its cause, instead of calling it offline', async () => {
    const bug = new SyntaxError('Unexpected token < in JSON');
    const { api } = client(() => {
      throw bug;
    }, null);
    const call = unwrap(api.GET('/config'));
    await expect(call).rejects.toEqual(expect.objectContaining({ code: 'unknown', status: 0 }));
    await expect(call).rejects.toHaveProperty('cause', bug);
  });

  it('passes an ApiError thrown below it through unchanged', async () => {
    const thrown = new ApiError(503, 'config_unavailable', 'Try again soon.');
    const { api } = client(() => {
      throw thrown;
    }, null);
    await expect(unwrap(api.GET('/config'))).rejects.toBe(thrown);
  });
});
