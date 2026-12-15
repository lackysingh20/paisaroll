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

describe('platformFetch failures', () => {
  afterEach(() => jest.restoreAllMocks());

  /** A fetch that never answers until its signal aborts, like a stalled connection. */
  function stalledFetch() {
    return jest.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('fetch failed: aborted')));
        }),
    );
  }

  it('gives up after the timeout and says so', async () => {
    stalledFetch();
    await expect(platformFetch(new Request('https://api.test/me'), null, 20)).rejects.toEqual(
      expect.objectContaining({ name: 'TransportError', kind: 'timeout' }),
    );
  });

  it("follows the caller's abort signal", async () => {
    stalledFetch();
    const controller = new AbortController();
    const call = platformFetch(new Request('https://api.test/me'), controller.signal, 10_000);
    controller.abort();
    await expect(call).rejects.toEqual(expect.objectContaining({ kind: 'aborted' }));
  });

  it('reports a failure to reach the server as a network error', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('fetch failed: offline'));
    await expect(platformFetch(new Request('https://api.test/me'))).rejects.toEqual(
      expect.objectContaining({ kind: 'network' }),
    );
  });
});
