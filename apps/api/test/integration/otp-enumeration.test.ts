import { schema } from '@paisaroll/db';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHarness, uuid } from '../support/harness';
import { statementsOf } from '../support/query-count';

/**
 * The app's sign-in must not say whether a number has an account to someone who doesn't hold it
 * (auth-sessions.md §2.2; T7). The web deletion page's side is in web-delete-hardening.test.ts.
 */
const h = useHarness();
const KNOWN = '+919876543210';
const UNKNOWN = '+919812345678';
const NEXT_DAY = '2026-12-07T04:30:00.000Z';

type Answer = Awaited<ReturnType<typeof h.call>>;

/** What an outsider sees of an answer, without the ids that differ on every request. */
function outside(res: Answer) {
  const headers = Object.fromEntries(res.headers);
  delete headers['x-request-id'];
  const body = structuredClone(res.body) as Record<string, unknown> & {
    error?: Record<string, unknown>;
  };
  if (body.error) delete body.error.requestId;
  if (body.otpRequestId) body.otpRequestId = typeof body.otpRequestId;
  return { status: res.status, headers, body };
}

/** An account for KNOWN, a day old, so its own sign-in code is out of the number's limits. */
async function account() {
  h.clock.set('2026-12-06T04:30:00.000Z');
  const me = await h.signIn(KNOWN);
  h.clock.set(NEXT_DAY);
  h.sender.sent.length = 0;
  return me;
}

const verify = (phone: string, deviceId: string, otpRequestId: string, code: string) =>
  h.call('POST', '/auth/otp/verify', {
    body: {
      otpRequestId,
      phone,
      code,
      device: {
        deviceId,
        platform: 'android',
        appVersion: '1.0.0',
        model: 'Pixel 7',
        osVersion: '16',
      },
      consents: [],
    },
  });

/** Every step someone without the phone can take: ask, ask again, guess until locked, ask. */
async function walk(phone: string) {
  h.clock.set(NEXT_DAY);
  const device = uuid();
  const sent = await h.sendOtp(phone, device);
  const wrong = h.sender.lastCodeFor(phone) === '000000' ? '111111' : '000000';
  const id = sent.body.otpRequestId as string;
  const seen = [sent, await h.sendOtp(phone, device), await verify(phone, device, uuid(), wrong)];
  for (let i = 0; i < 4; i++) seen.push(await verify(phone, device, id, wrong));
  seen.push(await h.sendOtp(phone, device));
  return seen.map(outside);
}

describe('sign-in doesn’t say whether a number has an account', () => {
  const STEPS = [202, 429, 410, 400, 400, 423, 423, 423];

  it('in the status, body or headers of any step before the right code', async () => {
    await account();
    const known = await walk(KNOWN);
    expect(known.map((s) => s.status)).toEqual(STEPS);
    expect(await walk(UNKNOWN)).toEqual(known);
  });

  it('nor while the account waits to be erased', async () => {
    const me = await account();
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, me.user.id));
    const known = await walk(KNOWN);
    expect(known.map((s) => s.status)).toEqual(STEPS);
    expect(await walk(UNKNOWN)).toEqual(known);
  });

  it('to a signed-in member who asks to move their account to that number', async () => {
    await account();
    const asker = await h.signIn('+919833333333');
    const ask = async (phone: string) => {
      const res = await h.sendOtp(
        phone,
        asker.deviceId,
        { purpose: 'phone_change' },
        asker.tokens.accessToken,
      );
      const wrong = h.sender.lastCodeFor(phone) === '000000' ? '111111' : '000000';
      const guess = await h.call('POST', '/me/phone', {
        token: asker.tokens.accessToken,
        body: { phone, otpRequestId: res.body.otpRequestId, code: wrong },
      });
      return [outside(res), outside(guess)];
    };
    const known = await ask(KNOWN);
    expect(known.map((s) => s.status)).toEqual([202, 400]);
    expect(await ask(UNKNOWN)).toEqual(known);
  });

  describe('in the work done, or the time it takes', () => {
    afterEach(() => vi.restoreAllMocks());

    it('runs the same statements for both, and never looks for an account', async () => {
      await account();
      const work = async (phone: string) => {
        const device = uuid();
        let id = '';
        const send = await statementsOf(h.pool, async () => {
          id = (await h.sendOtp(phone, device)).body.otpRequestId as string;
        });
        const wrong = h.sender.lastCodeFor(phone) === '000000' ? '111111' : '000000';
        const guess = await statementsOf(h.pool, () => verify(phone, device, id, wrong));
        return [...send, ...guess];
      };
      const known = await work(KNOWN);
      expect(known.length).toBeGreaterThan(5);
      expect(known.filter((s) => /"users"/.test(s))).toEqual([]);
      expect(await work(UNKNOWN)).toEqual(known);
    });

    it('waits for the SMS provider for both, and tells both when it fails', async () => {
      await account();
      const SMS_MS = 200;
      const send = vi.spyOn(h.sender, 'send').mockImplementation(() => wait(SMS_MS));
      for (const phone of [KNOWN, UNKNOWN]) {
        const start = performance.now();
        expect((await h.sendOtp(phone, uuid())).status).toBe(202);
        expect(performance.now() - start).toBeGreaterThanOrEqual(SMS_MS - 5);
      }
      expect(send).toHaveBeenCalledTimes(2);

      h.clock.advance(60_000);
      send.mockRejectedValue(new Error('provider down'));
      const known = outside(await h.sendOtp(KNOWN, uuid()));
      expect(known.status).toBe(503);
      expect(outside(await h.sendOtp(UNKNOWN, uuid()))).toEqual(known);
    });
  });
});
