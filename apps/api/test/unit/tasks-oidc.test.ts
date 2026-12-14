import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createWorkerApp } from '../../src/app';
import { createLogger } from '../../src/core/logger';
import { createTaskTokenVerifier, type Jwk } from '../../src/core/tasks-oidc';
import { FakeClock, logCapture } from '../support/config';

const AUDIENCE = 'https://worker-abc123-el.a.run.app';
const INVOKER = 'tasks-invoker@paisaroll-prod.iam.gserviceaccount.com';

function keyPair(kid: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }) as Jwk;
  return { kid, privateKey, jwk: { ...jwk, kid } };
}

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

function token(
  key: { kid: string; privateKey: KeyObject },
  claims: Record<string, unknown>,
  header: Record<string, unknown> = {},
) {
  const h = b64({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header });
  const p = b64(claims);
  const s = sign('RSA-SHA256', Buffer.from(`${h}.${p}`), key.privateKey).toString('base64url');
  return `${h}.${p}.${s}`;
}

function setup() {
  const clock = new FakeClock();
  const now = Math.floor(clock.now().getTime() / 1000);
  const google = keyPair('g1');
  let fetches = 0;
  let published: Jwk[] = [google.jwk];
  const verify = createTaskTokenVerifier({
    audience: AUDIENCE,
    email: INVOKER,
    clock,
    fetchJwks: async () => {
      fetches++;
      return published;
    },
  });
  const good = {
    iss: 'https://accounts.google.com',
    aud: AUDIENCE,
    email: INVOKER,
    email_verified: true,
    iat: now,
    exp: now + 3600,
    sub: '1234567890',
  };
  return {
    clock,
    now,
    google,
    verify,
    good,
    fetches: () => fetches,
    publish: (keys: Jwk[]) => (published = keys),
  };
}

describe('Cloud Tasks OIDC token (worker)', () => {
  it('accepts a Google-signed token for the worker and the invoker account', async () => {
    const t = setup();
    await expect(t.verify(token(t.google, t.good))).resolves.toBeUndefined();
    await expect(
      t.verify(token(t.google, { ...t.good, iss: 'accounts.google.com' })),
    ).resolves.toBeUndefined();
  });

  it.each([
    ['another audience', { aud: 'https://api.paisaroll.com' }],
    ['another account', { email: 'someone@paisaroll-prod.iam.gserviceaccount.com' }],
    ['an unverified email', { email_verified: false }],
    ['another issuer', { iss: 'https://evil.example' }],
    ['an expired token', { exp: 1_000 }],
    ['a token issued in the future', { iat: 4_000_000_000 }],
  ])('refuses %s', async (_label, change) => {
    const t = setup();
    await expect(t.verify(token(t.google, { ...t.good, ...change }))).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });
  });

  it('refuses a token signed by a key Google did not publish, and any alg but RS256', async () => {
    const t = setup();
    const forger = keyPair('g1');
    await expect(t.verify(token(forger, t.good))).rejects.toMatchObject({ status: 401 });
    const parts = token(t.google, t.good).split('.');
    const none = `${b64({ alg: 'none', kid: 'g1' })}.${parts[1]}.`;
    await expect(t.verify(none)).rejects.toMatchObject({ status: 401 });
    await expect(t.verify(token(t.google, t.good, { alg: 'HS256' }))).rejects.toMatchObject({
      status: 401,
    });
    await expect(t.verify('not-a-token')).rejects.toMatchObject({ status: 401 });
  });

  it('fetches keys again for a new key id, at most once a minute, and fails closed', async () => {
    const t = setup();
    await t.verify(token(t.google, t.good));
    expect(t.fetches()).toBe(1);
    const rotated = keyPair('g2');
    t.publish([t.google.jwk, rotated.jwk]);
    // The first fetch was just now: a new kid within the minute is refused without a fetch.
    await expect(t.verify(token(rotated, t.good))).rejects.toMatchObject({ status: 401 });
    expect(t.fetches()).toBe(1);
    t.clock.advance(60_000);
    await expect(t.verify(token(rotated, t.good))).resolves.toBeUndefined();
    expect(t.fetches()).toBe(2);

    const down = createTaskTokenVerifier({
      audience: AUDIENCE,
      email: INVOKER,
      clock: t.clock,
      fetchJwks: async () => {
        throw new Error('network');
      },
    });
    await expect(down(token(t.google, t.good))).rejects.toMatchObject({ status: 401 });
  });

  it('guards every worker route but /health, and never logs the token', async () => {
    const t = setup();
    const logs = logCapture();
    const app = createWorkerApp({
      logger: createLogger({
        level: 'info',
        service: 'worker',
        env: 'test',
        destination: logs.stream,
      }),
      verifyTask: t.verify,
    });
    expect((await app.request('/health')).status).toBe(200);
    const bare = await app.request('/tasks/push-fanout', { method: 'POST' });
    expect(bare.status).toBe(401);
    expect((await bare.json()).error.code).toBe('unauthorized');
    const forged = token(keyPair('g1'), t.good);
    const bad = await app.request('/tasks/push-fanout', {
      method: 'POST',
      headers: { authorization: `Bearer ${forged}` },
    });
    expect(bad.status).toBe(401);
    // A good token gets through the check; no route is mounted there yet.
    const good = token(t.google, t.good);
    const ok = await app.request('/tasks/push-fanout', {
      method: 'POST',
      headers: { authorization: `Bearer ${good}` },
    });
    expect(ok.status).toBe(404);
    const logText = logs.lines.join('\n');
    expect(logText).not.toContain(good.split('.')[2]!.slice(0, 20));
    expect(logText).not.toContain(forged.split('.')[2]!.slice(0, 20));
  });
});
