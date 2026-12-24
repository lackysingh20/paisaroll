import { schema } from '@paisaroll/db';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHarness, uuid } from '../support/harness';

/**
 * The two routes behind paisaroll.com/delete-account, the only ones a web page may call
 * (website-setup.md §5; security.md §8). Limits and the lock are in otp-limits-shared.test.ts.
 */
const ANSWER_MS = 300;
const h = useHarness({ webCodeAnswerMs: ANSWER_MS });
const WEB = 'https://paisaroll.com';
const SEND = '/web/privacy/delete/otp';
const DELETE = '/web/privacy/delete';
const PHONE = '+919876543210';
const OTHER = '+919812345678';

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  h.app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: WEB, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const bodies = {
  [SEND]: { phone: PHONE },
  [DELETE]: { phone: PHONE, otpRequestId: uuid(), code: '123456' },
} as const;
const paths = [SEND, DELETE] as const;

/** An account for PHONE and none for OTHER, past the resend wait. */
async function account() {
  const me = await h.signIn(PHONE);
  h.sender.sent.length = 0;
  return me;
}

describe('only the website’s own page may call them', () => {
  const FOREIGN = [
    'https://evil.example',
    'http://paisaroll.com',
    'https://paisaroll.com.evil.example',
    'https://www.paisaroll.com',
    'https://admin.paisaroll.com',
    'null',
  ];

  it.each(paths.flatMap((p) => FOREIGN.map((o) => [p, o] as const)))(
    '%s from %s: refused before anything is counted, saved or sent',
    async (path, origin) => {
      await account();
      const [codes, counters] = [
        await h.db.$count(schema.otpRequests),
        await h.db.$count(schema.rateLimits),
      ];
      const res = await post(path, bodies[path], { origin });
      expect(res.status).toBe(400);
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      expect(h.sender.sent).toEqual([]);
      expect(await h.db.$count(schema.otpRequests)).toBe(codes);
      expect(await h.db.$count(schema.rateLimits)).toBe(counters);
    },
  );

  // The three types a page on another site can send with no preflight to ask permission first.
  it.each([
    'text/plain',
    'application/x-www-form-urlencoded',
    'multipart/form-data; boundary=x',
    '',
  ])('a JSON body labelled "%s" is refused, on these and on the sign-in routes', async (type) => {
    await account();
    for (const [path, body] of [
      ...Object.entries(bodies),
      ['/auth/otp/send', { phone: PHONE, deviceId: uuid() }] as const,
    ]) {
      const res = await post(path, body, { 'content-type': type });
      expect(res.status, path).toBe(400);
    }
    expect(h.sender.sent).toEqual([]);
  });

  it('sends no cookie and accepts no credentials', async () => {
    const res = await post(SEND, { phone: OTHER });
    expect(res.status).toBe(202);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
    expect(res.headers.get('vary')).toMatch(/origin/i);
  });

  it('still answers a caller that isn’t a browser page (no Origin)', async () => {
    expect((await h.call('POST', SEND, { body: { phone: OTHER } })).status).toBe(202);
  });
});

describe('no answer says whether a number has an account', () => {
  /** The same steps for a number; what an outsider sees of each. */
  async function walk(phone: string) {
    const seen: unknown[] = [];
    const note = async (res: Response) => {
      const headers = Object.fromEntries(res.headers);
      delete headers['x-request-id'];
      const body = (await res.json()) as Record<string, Record<string, unknown>>;
      if (body.error) delete body.error.requestId;
      const id = body.otpRequestId as unknown as string;
      seen.push({ status: res.status, headers, body: { ...body, otpRequestId: typeof id } });
      return id;
    };
    // A guess is wrong for every number unless it is the code; pick one that isn't.
    const guess = () => (h.sender.lastCodeFor(phone) === '000000' ? '111111' : '000000');
    const id = await note(await post(SEND, { phone }));
    await note(await post(SEND, { phone })); // too soon
    await note(await post(DELETE, { phone, otpRequestId: uuid(), code: guess() })); // unknown id
    for (let i = 0; i < 4; i++) {
      await note(await post(DELETE, { phone, otpRequestId: id, code: guess() }));
    }
    await note(await post(SEND, { phone })); // locked
    return seen;
  }

  it('in the status, body or headers of any step: sent, too soon, wrong, locked', async () => {
    await account();
    // Past the sign-in's own code, which the number's limits count.
    h.clock.set('2026-12-07T04:30:00.000Z');
    const known = await walk(PHONE);
    const unknown = await walk(OTHER);
    expect(known.map((s) => (s as { status: number }).status)).toEqual([
      202, 429, 410, 400, 400, 423, 423, 423,
    ]);
    expect(unknown).toEqual(known);
  });

  // An account that isn't in the ordinary state must look like any other number too.
  it('also while an account waits to be erased, and for a code that ran out', async () => {
    const me = await account();
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, me.user.id));
    h.clock.set('2026-12-07T04:30:00.000Z');
    const steps = async (phone: string) => {
      const sent = await post(SEND, { phone });
      const { otpRequestId } = (await sent.json()) as { otpRequestId: string };
      h.clock.advance(6 * 60_000);
      const late = await post(DELETE, {
        phone,
        otpRequestId,
        code: h.sender.lastCodeFor(phone) ?? '000000',
      });
      const { error } = (await late.json()) as { error: Record<string, unknown> };
      delete error.requestId;
      return [sent.status, late.status, error];
    };
    const known = await steps(PHONE);
    h.clock.set('2026-12-07T04:30:00.000Z');
    expect(known.slice(0, 2)).toEqual([202, 410]);
    expect(await steps(OTHER)).toEqual(known);
  });

  it('at the per-address limit: both routes refuse both numbers with the same answer', async () => {
    await account();
    const ip = '198.51.100.7';
    const from = async (path: (typeof paths)[number], phone: string) => {
      const res = await h.call('POST', path, { body: { ...bodies[path], phone }, ip });
      const error = { ...res.body.error };
      delete error.requestId;
      return [res.status, res.headers.get('retry-after'), error];
    };
    for (const [path, limit] of [
      [SEND, 60],
      [DELETE, 100],
    ] as const) {
      for (let i = 0; i < limit; i++) await from(path, `+91970000${String(i).padStart(4, '0')}`);
      const known = await from(path, PHONE);
      expect([known[0], (known[2] as { code: string }).code]).toEqual([429, 'rate_limited']);
      expect(await from(path, OTHER)).toEqual(known);
    }
  });

  describe('in how long the code request takes', () => {
    afterEach(() => vi.restoreAllMocks());
    const timed = async (phone: string) => {
      const start = performance.now();
      expect((await post(SEND, { phone })).status).toBe(202);
      return performance.now() - start;
    };

    it.each([
      ['a slow SMS provider', ANSWER_MS * 3],
      ['a quick one', 5],
    ])('%s: both numbers get their answer after the same fixed time', async (_name, ms) => {
      await account();
      let delivered = 0;
      const send = vi.spyOn(h.sender, 'send').mockImplementation(async () => {
        await wait(ms);
        delivered += 1;
      });
      const known = await timed(PHONE);
      const unknown = await timed(OTHER);
      for (const took of [known, unknown]) {
        expect(took).toBeGreaterThanOrEqual(ANSWER_MS - 5);
        expect(took).toBeLessThan(ANSWER_MS * 2);
      }
      // The slow message still goes out, after the answer.
      expect(send).toHaveBeenCalledTimes(1);
      await expect.poll(() => delivered).toBe(1);
    });

    it('a provider that fails late is logged, not thrown away', async () => {
      await account();
      vi.spyOn(h.sender, 'send').mockImplementation(async () => {
        await wait(ANSWER_MS * 2);
        throw new Error('provider timed out');
      });
      expect(await timed(PHONE)).toBeLessThan(ANSWER_MS * 2);
      await expect.poll(() => h.logs.lines.some((l) => l.includes('"otp_send_failed"'))).toBe(true);
    });
  });
});

describe('security headers', () => {
  it.each([
    ['sent', () => post(SEND, { phone: OTHER }), 202],
    ['refused', () => post(SEND, { phone: 'x' }), 400],
    ['another site', () => post(SEND, { phone: OTHER }, { origin: 'https://evil.example' }), 400],
    ['the code step', () => post(DELETE, bodies[DELETE]), 410],
    ['a path that isn’t there', () => post('/web/nope', {}), 404],
  ] as const)('%s: loads nothing, can’t be framed, isn’t cached', async (_name, call, status) => {
    const res = await call();
    expect(res.status).toBe(status);
    expect(res.headers.get('content-security-policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('strict-transport-security')).toMatch(/^max-age=\d{8}/);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
