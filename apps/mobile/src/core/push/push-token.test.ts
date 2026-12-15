import createClient from 'openapi-fetch';

import { ApiError, type paths } from '@/core/api';

import { registerPushToken } from './push-token';

const TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';

function api(status: number) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const client = createClient<paths>({
    baseUrl: 'https://api.test',
    fetch: async (req: Request) => {
      requests.push({
        method: req.method,
        path: new URL(req.url).pathname,
        body: await req.json(),
      });
      return status === 204
        ? new Response(null, { status })
        : Response.json({ error: { code: 'validation_failed', message: 'Bad token' } }, { status });
    },
  });
  return { client, requests };
}

describe('registerPushToken (stub)', () => {
  it("sends this phone's Expo push token", async () => {
    const { client, requests } = api(204);
    await registerPushToken(client, TOKEN);
    expect(requests).toEqual([
      { method: 'PUT', path: '/devices/push-token', body: { expoPushToken: TOKEN } },
    ]);
  });

  it('rejects with the API error when the server refuses it', async () => {
    const { client } = api(400);
    await expect(registerPushToken(client, 'nope')).rejects.toBeInstanceOf(ApiError);
  });
});
