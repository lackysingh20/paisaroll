import { platformFetch } from './platform-fetch';

describe('platformFetch', () => {
  it('passes URL, method, headers and a string body, never a Request object', async () => {
    const spy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    await platformFetch(
      new Request('https://api.test/consents/marketing', {
        method: 'PUT',
        headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' },
        body: '{"status":"granted"}',
      }),
    );
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe('https://api.test/consents/marketing');
    expect(init).toMatchObject({
      method: 'PUT',
      headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
      body: '{"status":"granted"}',
    });
    spy.mockRestore();
  });

  it('sends no body on GET', async () => {
    const spy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    await platformFetch(new Request('https://api.test/me'));
    expect(spy.mock.calls[0]![1]).toMatchObject({ method: 'GET', body: undefined });
    spy.mockRestore();
  });
});
