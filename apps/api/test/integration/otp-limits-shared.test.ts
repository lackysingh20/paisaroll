import {
  requestDeletion,
  requestExport,
  requestWebDeletion,
  sendOtp as sendOtpRoute,
  sendWebDeletionOtp,
  verifyOtp as verifyOtpRoute,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness, uuid } from '../support/harness';

// auth-sessions.md §2.1, §2.3, §2.5 and §12: the limits and the lock belong to the number, so sign-in,
// export, deletion and the web deletion page share them. otp.test.ts covers sign-in alone.
const h = useHarness();
const PHONE = '+919876543210';
const MIN = 60_000;
const HOUR = 60 * MIN;

type Me = Awaited<ReturnType<typeof h.signIn>>;
type Route = 'sign-in' | 'export' | 'delete' | 'web delete';
const ROUTES: Route[] = ['sign-in', 'export', 'delete', 'web delete'];
const VERIFY = {
  'sign-in': verifyOtpRoute,
  export: requestExport,
  delete: requestDeletion,
  'web delete': requestWebDeletion,
};

/** Asks for a code the way each screen does. */
function send(route: Route, me: Me, ip?: string) {
  const at = ip ? { ip } : {};
  if (route === 'web delete') {
    return h.call('POST', '/web/privacy/delete/otp', { body: { phone: PHONE }, ...at });
  }
  const purpose = route === 'sign-in' ? 'login' : route;
  return h.call('POST', '/auth/otp/send', {
    body: { phone: PHONE, deviceId: me.deviceId, purpose },
    token: me.tokens.accessToken,
    ...at,
  });
}

/** Gives a code the way each screen does. */
function answer(route: Route, me: Me, otpRequestId: string, code: string, ip?: string) {
  const at = ip ? { ip } : {};
  if (route === 'sign-in') {
    return h.call('POST', '/auth/otp/verify', {
      body: {
        otpRequestId,
        phone: PHONE,
        code,
        device: { deviceId: me.deviceId, platform: 'android', appVersion: '1.0.0' },
        consents: [],
      },
      ...at,
    });
  }
  if (route === 'web delete') {
    return h.call('POST', '/web/privacy/delete', {
      body: { phone: PHONE, otpRequestId, code },
      ...at,
    });
  }
  return h.call('POST', `/privacy/${route}`, {
    body: { otpRequestId, code },
    token: me.tokens.accessToken,
    ...at,
  });
}

const right = () => h.sender.lastCodeFor(PHONE)!;
const wrong = () => (right() === '000000' ? '000001' : '000000');

/** Signed in, with the sign-in's own send out of the 10-minute window. */
async function signedIn() {
  const me = await h.signIn(PHONE);
  h.clock.advance(11 * MIN);
  return me;
}

describe('3 wrong codes lock the number for 15 minutes, whichever route they came in on', () => {
  it.each(ROUTES)('%s: the lock holds on every route, then lifts', async (route) => {
    const me = await signedIn();
    const sent = await send(route, me);
    expect(sent.status).toBe(202);
    const code = right();
    const bad = wrong();
    for (const attemptsLeft of [2, 1]) {
      const res = await answer(route, me, sent.body.otpRequestId, bad);
      expectContract(res, VERIFY[route], 400);
      expect(res.body.error).toMatchObject({ code: 'otp_invalid', attemptsLeft });
    }
    const third = await answer(route, me, sent.body.otpRequestId, bad);
    expectContract(third, VERIFY[route], 423);
    expect(third.body.error).toMatchObject({ code: 'otp_locked', retryAfterSeconds: 900 });
    expect(third.headers.get('retry-after')).toBe('900');

    // The right code no longer works, and no route sends another.
    expect((await answer(route, me, sent.body.otpRequestId, code)).status).toBe(423);
    for (const other of ROUTES) {
      const refused = await send(other, me);
      expect(refused.status, other).toBe(423);
      expect(refused.body.error.code, other).toBe('otp_locked');
    }
    expect(await h.db.select().from(schema.privacyRequests)).toEqual([]);

    h.clock.advance(15 * MIN - 1);
    expect((await send(route, me)).status).toBe(423);
    h.clock.advance(1);
    const fresh = await send(route, me);
    expect(fresh.status).toBe(202);
    expect((await answer(route, me, fresh.body.otpRequestId, right())).status).toBeLessThan(300);
  });

  it('one wrong code on each of three routes locks it too', async () => {
    const me = await signedIn();
    const statuses: number[] = [];
    for (const route of ['web delete', 'export', 'sign-in'] as const) {
      const sent = await send(route, me);
      expect(sent.status).toBe(202);
      statuses.push((await answer(route, me, sent.body.otpRequestId, wrong())).status);
      h.clock.advance(31_000);
    }
    expect(statuses).toEqual([400, 400, 423]);
  });
});

describe('sends per number are shared by the routes', () => {
  it('3 in 10 minutes, whatever they are for', async () => {
    const me = await signedIn();
    for (const route of ['sign-in', 'export', 'web delete'] as const) {
      expect((await send(route, me)).status, route).toBe(202);
      h.clock.advance(MIN);
    }
    for (const route of ROUTES) {
      const res = await send(route, me);
      expectContract(res, route === 'web delete' ? sendWebDeletionOtp : sendOtpRoute, 429);
      expect(res.body.error, route).toMatchObject({
        code: 'otp_rate_limited',
        retryAfterSeconds: 7 * 60,
      });
      expect(res.headers.get('retry-after')).toBe(String(7 * 60));
    }
  });

  it('5 in an IST day, whatever they are for', async () => {
    const me = await signedIn(); // the 1st
    for (const route of ROUTES) {
      expect((await send(route, me)).status, route).toBe(202); // 2nd to 5th
      h.clock.advance(4 * MIN); // inside the 30-minute access token
    }
    for (const route of ROUTES) {
      const res = await send(route, me);
      expect(res.status, route).toBe(429);
      expect(res.body.error.code, route).toBe('otp_rate_limited');
    }
    h.clock.set('2026-12-06T18:30:00.000Z'); // 00:00 IST
    expect((await send('web delete', me)).status).toBe(202);
  });
});

describe('a code proves one thing once (OtpProof, §12 item 7)', () => {
  it.each(['export', 'delete', 'web delete'] as const)(
    '%s: refused at 5 minutes, and for another route',
    async (route) => {
      const me = await signedIn();
      const sent = await send(route, me);
      const code = right();
      for (const other of ROUTES.filter((r) => r !== route)) {
        const res = await answer(other, me, sent.body.otpRequestId, code);
        expect(res.status, other).toBe(410);
      }
      h.clock.advance(5 * MIN);
      const late = await answer(route, me, sent.body.otpRequestId, code);
      expectContract(late, VERIFY[route], 410);
      expect(await h.db.select().from(schema.privacyRequests)).toEqual([]);
    },
  );

  it('export: the same code can’t be used twice', async () => {
    const me = await signedIn();
    const sent = await send('export', me);
    const code = right();
    expect((await answer('export', me, sent.body.otpRequestId, code)).status).toBe(202);
    expect((await answer('export', me, sent.body.otpRequestId, code)).status).toBe(410);
  });
});

describe('per-IP limits (PROPOSED values, core/policy.ts)', () => {
  const IP = '198.51.100.7';

  it('sign-in and the web page share 60 sends an hour', async () => {
    const phone = (i: number) => `+91970000${String(i).padStart(4, '0')}`;
    const byWeb = (i: number, ip = IP) =>
      h.call('POST', '/web/privacy/delete/otp', { body: { phone: phone(i) }, ip });
    const byApp = (i: number, ip = IP) =>
      h.call('POST', '/auth/otp/send', { body: { phone: phone(i), deviceId: uuid() }, ip });
    for (let i = 0; i < 60; i++) {
      expect((await (i % 2 ? byWeb : byApp)(i)).status).toBe(202);
    }
    const over = await byWeb(60);
    expectContract(over, sendWebDeletionOtp, 429);
    expect(over.body.error.code).toBe('rate_limited');
    expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await byApp(61)).status).toBe(429);
    expect((await byWeb(60, '198.51.100.8')).status).toBe(202);
    h.clock.advance(HOUR);
    expect((await byWeb(60)).status).toBe(202);
  });

  it('sign-in and the web page share 100 code checks in 10 minutes', async () => {
    const me = await signedIn();
    for (let i = 0; i < 100; i++) {
      const route = i % 2 ? 'web delete' : 'sign-in';
      const res = await answer(route, { ...me, deviceId: uuid() }, uuid(), '123456', IP);
      expect(res.status).toBe(410);
    }
    for (const route of ['sign-in', 'web delete'] as const) {
      const over = await answer(route, { ...me, deviceId: uuid() }, uuid(), '123456', IP);
      expectContract(over, VERIFY[route], 429);
      expect(over.body.error.code).toBe('rate_limited');
    }
  });
});

describe('guessing faster than the count', () => {
  it('twenty codes at once get at most two "wrong" answers before the lock', async () => {
    const me = await signedIn();
    const sent = await send('export', me);
    const bad = wrong();
    const res = await Promise.all(
      Array.from({ length: 20 }, () => answer('export', me, sent.body.otpRequestId, bad)),
    );
    const count = (status: number) => res.filter((r) => r.status === status).length;
    expect([count(400), count(423)]).toEqual([2, 18]);
  });
});
