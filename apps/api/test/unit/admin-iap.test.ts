import { describe, expect, it } from 'vitest';
import { createIapVerifier } from '../../src/admin/iap';
import { AppError } from '../../src/core/errors';
import { FakeClock } from '../support/config';
import { FakeIap, TEST_IAP_AUDIENCE } from '../support/iap';

const who = { sub: 'accounts.google.com:111', email: 'asha@paisaroll.com' };

function setup() {
  const clock = new FakeClock();
  const iap = new FakeIap();
  const verifier = createIapVerifier({
    audience: TEST_IAP_AUDIENCE,
    clock,
    fetchJwks: iap.fetchJwks,
  });
  const now = () => Math.floor(clock.now().getTime() / 1000);
  return { clock, iap, verifier, now };
}

async function expect401(p: Promise<unknown>) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).status).toBe(401);
  expect((err as AppError).code).toBe('unauthorized');
}

describe('IAP assertion verification', () => {
  it('accepts a valid assertion and returns sub and email', async () => {
    const { iap, verifier, now } = setup();
    await expect(verifier.verify(iap.assertion(who, now()))).resolves.toEqual(who);
  });

  it('rejects garbage, a wrong part count and a non-JSON header', async () => {
    const { verifier } = setup();
    await expect401(verifier.verify(''));
    await expect401(verifier.verify('a.b'));
    await expect401(verifier.verify('not.json.here'));
  });

  it('rejects any algorithm but ES256, including "none"', async () => {
    const { iap, verifier, now } = setup();
    await expect401(verifier.verify(iap.assertion(who, now(), { header: { alg: 'HS256' } })));
    const none = iap.assertion(who, now(), { header: { alg: 'none' } });
    await expect401(verifier.verify(`${none.split('.').slice(0, 2).join('.')}.`));
  });

  it('rejects a signature from another key with the same kid', async () => {
    const { verifier, now } = setup();
    const impostor = new FakeIap('test-key-1');
    await expect401(verifier.verify(impostor.assertion(who, now())));
  });

  it('rejects a tampered payload', async () => {
    const { iap, verifier, now } = setup();
    const [h, , s] = iap.assertion(who, now()).split('.');
    const forged = Buffer.from(
      JSON.stringify({ iss: 'https://cloud.google.com/iap', aud: TEST_IAP_AUDIENCE, sub: 'x' }),
    ).toString('base64url');
    await expect401(verifier.verify(`${h}.${forged}.${s}`));
  });

  it('checks iss and aud', async () => {
    const { iap, verifier, now } = setup();
    await expect401(
      verifier.verify(iap.assertion(who, now(), { claims: { iss: 'https://evil.example' } })),
    );
    await expect401(
      verifier.verify(
        iap.assertion(who, now(), { claims: { aud: '/projects/1/global/backendServices/2' } }),
      ),
    );
  });

  it('allows 30 s of skew on exp and iat, and no more', async () => {
    const { iap, verifier, now } = setup();
    const t = now();
    await expect(
      verifier.verify(iap.assertion(who, t, { claims: { exp: t - 30 } })),
    ).resolves.toEqual(who);
    await expect401(verifier.verify(iap.assertion(who, t, { claims: { exp: t - 31 } })));
    await expect(
      verifier.verify(iap.assertion(who, t, { claims: { iat: t + 30 } })),
    ).resolves.toEqual(who);
    await expect401(verifier.verify(iap.assertion(who, t, { claims: { iat: t + 31 } })));
  });

  it('needs sub and email', async () => {
    const { iap, verifier, now } = setup();
    await expect401(verifier.verify(iap.assertion({ sub: '', email: who.email }, now())));
    await expect401(verifier.verify(iap.assertion({ sub: who.sub, email: '' }, now())));
  });

  it('caches keys, refetches on an unknown kid, and at most once a minute', async () => {
    const clock = new FakeClock();
    const now = () => Math.floor(clock.now().getTime() / 1000);
    const first = new FakeIap('key-1');
    const second = new FakeIap('key-2');
    let published = [first.jwk];
    let fetches = 0;
    const verifier = createIapVerifier({
      audience: TEST_IAP_AUDIENCE,
      clock,
      fetchJwks: async () => {
        fetches += 1;
        return { keys: published };
      },
    });

    await verifier.verify(first.assertion(who, now()));
    await verifier.verify(first.assertion(who, now()));
    expect(fetches).toBe(1);

    // Google publishes key-2. Within a minute of the last fetch an unknown kid doesn't refetch.
    published = [first.jwk, second.jwk];
    await expect401(verifier.verify(second.assertion(who, now())));
    expect(fetches).toBe(1);

    // After a minute it refetches and finds key-2.
    clock.advance(61_000);
    await expect(verifier.verify(second.assertion(who, now()))).resolves.toEqual(who);
    expect(fetches).toBe(2);

    // A kid that is never published keeps failing.
    clock.advance(61_000);
    await expect401(verifier.verify(new FakeIap('key-x').assertion(who, now())));
    expect(fetches).toBe(3);
  });

  it('fails closed when the key fetch fails', async () => {
    const clock = new FakeClock();
    const iap = new FakeIap();
    const verifier = createIapVerifier({
      audience: TEST_IAP_AUDIENCE,
      clock,
      fetchJwks: () => Promise.reject(new Error('network down')),
    });
    await expect401(verifier.verify(iap.assertion(who, Math.floor(clock.now().getTime() / 1000))));
  });
});
