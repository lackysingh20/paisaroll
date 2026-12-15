import { describe, expect, it } from 'vitest';
import {
  createExpoPushSender,
  createPushSender,
  TestPushSender,
  type PushMessage,
} from '../../src/modules/notifications/push';

function fakeFetch(answer: (body: unknown) => Response) {
  const calls: { url: string; init: RequestInit; body: unknown }[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const body: unknown = JSON.parse(String(init.body));
    calls.push({ url: String(input), init, body });
    return answer(body);
  }) as typeof fetch;
  return { fn, calls };
}

const message = (n: number): PushMessage => ({
  to: `ExponentPushToken[${n}]`,
  body: 'A friend joined PaisaRoll with your invite.',
  data: { url: 'paisaroll://invite', kind: 'N18', variant: 'v1' },
});

describe('Expo push adapter', () => {
  it('sends at most 100 messages a request and maps each ticket in order', async () => {
    const f = fakeFetch((body) =>
      Response.json({
        data: (body as PushMessage[]).map((m, i) =>
          i === 1
            ? {
                status: 'error',
                message: `"${m.to}" is not a registered push notification recipient`,
                details: { error: 'DeviceNotRegistered', expoPushToken: m.to },
              }
            : { status: 'ok', id: `t-${m.to}` },
        ),
      }),
    );
    const messages = Array.from({ length: 101 }, (_, i) => message(i));
    const tickets = await createExpoPushSender({}, f.fn).send(messages);

    expect(f.calls.map((c) => c.url)).toEqual([
      'https://exp.host/--/api/v2/push/send',
      'https://exp.host/--/api/v2/push/send',
    ]);
    expect(f.calls.map((c) => (c.body as unknown[]).length)).toEqual([100, 1]);
    expect(f.calls[0]!.body).toEqual(messages.slice(0, 100));
    expect(tickets).toHaveLength(101);
    expect(tickets[0]).toEqual({ status: 'ok', id: 't-ExponentPushToken[0]' });
    // Only the error code is kept: Expo's message repeats the token.
    expect(tickets[1]).toEqual({ status: 'error', error: 'DeviceNotRegistered' });
    expect(tickets[100]).toEqual({ status: 'ok', id: 't-ExponentPushToken[100]' });
  });

  it('sends the access token only when one is set', async () => {
    const f = fakeFetch(() => Response.json({ data: [{ status: 'ok', id: 'x' }] }));
    await createExpoPushSender({ accessToken: 'secret' }, f.fn).send([message(1)]);
    await createExpoPushSender({}, f.fn).send([message(1)]);
    const headers = f.calls.map((c) => c.init.headers as Record<string, string>);
    expect(headers[0]!.authorization).toBe('Bearer secret');
    expect(headers[1]!.authorization).toBeUndefined();
  });

  it('fails a request Expo refuses, by status only', async () => {
    const f = fakeFetch(() => Response.json({ errors: [{ message: 'x' }] }, { status: 500 }));
    await expect(createExpoPushSender({}, f.fn).send([message(1)])).rejects.toThrow(
      /^expo: status 500$/,
    );
    const short = fakeFetch(() => Response.json({ data: [] }));
    await expect(createExpoPushSender({}, short.fn).send([message(1)])).rejects.toThrow(
      /^expo: 0 tickets for 1 messages$/,
    );
  });

  it('reads receipts, at most 1000 ids a request', async () => {
    const f = fakeFetch((body) =>
      Response.json({
        data: Object.fromEntries(
          (body as { ids: string[] }).ids.map((id) => [
            id,
            id === 'r-2'
              ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }
              : { status: 'ok' },
          ]),
        ),
      }),
    );
    const ids = Array.from({ length: 1001 }, (_, i) => `r-${i}`);
    const receipts = await createExpoPushSender({}, f.fn).receipts(ids);
    expect(f.calls.map((c) => c.url)).toEqual([
      'https://exp.host/--/api/v2/push/getReceipts',
      'https://exp.host/--/api/v2/push/getReceipts',
    ]);
    expect(f.calls.map((c) => (c.body as { ids: string[] }).ids.length)).toEqual([1000, 1]);
    expect(receipts.get('r-1')).toEqual({ status: 'ok' });
    expect(receipts.get('r-2')).toEqual({ status: 'error', error: 'DeviceNotRegistered' });
    expect(receipts.size).toBe(1001);
  });

  it('uses the test adapter only in local and test', () => {
    expect(() => new TestPushSender('prod')).toThrow(/refused/);
    expect(() => new TestPushSender('staging')).toThrow(/refused/);
    expect(createPushSender({ appEnv: 'test', providers: 'test' })).toBeInstanceOf(TestPushSender);
    expect(createPushSender({ appEnv: 'prod', providers: 'live' })).not.toBeInstanceOf(
      TestPushSender,
    );
  });

  it('test adapter: records messages and answers dead tokens and receipts as told', async () => {
    const t = new TestPushSender('test');
    t.deadTokens.add('ExponentPushToken[2]');
    const tickets = await t.send([message(1), message(2)]);
    expect(t.sent).toEqual([message(1), message(2)]);
    expect(tickets[0]).toMatchObject({ status: 'ok' });
    expect(tickets[1]).toEqual({ status: 'error', error: 'DeviceNotRegistered' });
    const id = (tickets[0] as { id: string }).id;
    t.receiptErrors.set(id, 'DeviceNotRegistered');
    expect(await t.receipts([id, 'other'])).toEqual(
      new Map([
        [id, { status: 'error', error: 'DeviceNotRegistered' }],
        ['other', { status: 'ok' }],
      ]),
    );
  });
});
