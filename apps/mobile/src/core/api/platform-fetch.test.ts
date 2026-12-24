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

describe('platformFetch and the body of the answer (offline-sync §11: 15 s for the whole answer)', () => {
  afterEach(() => jest.restoreAllMocks());

  /** Answers with headers and the first part of a body; `end` sends the rest, `cut` breaks it off. */
  function slowBody(status = 200) {
    let body!: ReadableStreamDefaultController<Uint8Array>;
    const bytes = (text: string) => new TextEncoder().encode(text);
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          body = controller;
          controller.enqueue(bytes('{"goals":'));
        },
      });
      return new Response(stream, { status, headers: { 'X-Request-Id': 'r1' } });
    });
    return {
      end: () => {
        body.enqueue(bytes('[]}'));
        body.close();
      },
      cut: () => body.error(new Error('connection lost')),
    };
  }
  const goals = () => new Request('https://api.test/goals');
  const soon = () => new Promise((resolve) => setTimeout(resolve, 10));

  it.each([200, 500])('gives up on a %i answer that starts and then stalls', async (status) => {
    slowBody(status);
    await expect(platformFetch(goals(), null, 20)).rejects.toEqual(
      expect.objectContaining({ name: 'TransportError', kind: 'timeout' }),
    );
  });

  it('follows the caller while the body is on its way', async () => {
    slowBody();
    const controller = new AbortController();
    const call = platformFetch(goals(), controller.signal, 10_000);
    await soon();
    controller.abort();
    await expect(call).rejects.toEqual(expect.objectContaining({ kind: 'aborted' }));
  });

  it('reports a connection lost in the middle of the body as a network error', async () => {
    const answer = slowBody();
    const call = platformFetch(goals(), null, 10_000);
    await soon();
    answer.cut();
    await expect(call).rejects.toEqual(expect.objectContaining({ kind: 'network' }));
  });

  it('hands over the whole answer: status, headers and body', async () => {
    const answer = slowBody(409);
    const call = platformFetch(goals(), null, 10_000);
    await soon();
    answer.end();
    const response = await call;
    expect(response.status).toBe(409);
    expect(response.headers.get('X-Request-Id')).toBe('r1');
    expect(await response.json()).toEqual({ goals: [] });
  });

  it('hands over an answer with no body', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    const response = await platformFetch(goals());
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
  });
});

it('an answer without a status is a failure, never a success', async () => {
  // As Jest's stand-in for Expo's native fetch answers; `new Response` would call it a 200.
  const before = globalThis.fetch;
  globalThis.fetch = (async () => ({ headers: new Headers(), text: async () => '' })) as never;
  try {
    await expect(platformFetch(new Request('https://api.test/me'))).rejects.toMatchObject({
      name: 'TransportError',
      kind: 'network',
    });
  } finally {
    globalThis.fetch = before;
  }
});
