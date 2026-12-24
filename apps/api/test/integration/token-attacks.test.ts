import { schema } from '@paisaroll/db';
import { and, eq, isNull } from 'drizzle-orm';
import { createHmac, createSign, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { buildDeps } from '../../src/core/deps';
import { deriveKey } from '../../src/core/crypto';
import { TestAttestationVerifier } from '../../src/modules/devices/attestation';
import { useAdminHarness } from '../support/admin-harness';
import { TEST_ENV, testConfig } from '../support/config';
import { uuid } from '../support/harness';

/**
 * Attacks on the access and refresh tokens (auth-sessions.md §4, §6), sent to a real route. The
 * arithmetic of the token itself is in unit/jwt.test.ts.
 */
const h = useAdminHarness();
const PHONE = '+919876543210';
const MINUTE = 60_000;

type Json = Record<string, unknown>;
const encode = (value: Json | string | Buffer) =>
  Buffer.from(
    typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value),
  ).toString('base64url');
const decode = (segment: string) =>
  JSON.parse(Buffer.from(segment, 'base64url').toString()) as Json;
const hs = (key: Buffer | string, input: string, hash = 'sha256') =>
  createHmac(hash, key).update(input).digest('base64url');
const me = (token: string) => h.call('GET', '/me', { token });
const refresh = (refreshToken: string, deviceId: string) =>
  h.call('POST', '/auth/refresh', { body: { refreshToken, deviceId } });
const outcome = (res: { status: number; body?: { error?: { code: string } } }) =>
  res.body?.error?.code ?? res.status;

/** Session rows that would still work, whichever token they belong to. */
const liveSessions = (userId: string) =>
  h.db
    .select()
    .from(schema.sessions)
    .where(
      and(
        eq(schema.sessions.userId, userId),
        isNull(schema.sessions.revokedAt),
        isNull(schema.sessions.rotatedAt),
      ),
    );

describe('algorithm confusion', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
  const realKey = deriveKey(TEST_ENV.JWT_SIGNING_KEY, 'jwt');

  /** A real token taken apart, so each forgery differs from it in one way only. */
  async function real() {
    const { tokens } = await h.signIn(PHONE);
    const [head, body, sig] = tokens.accessToken.split('.') as [string, string, string];
    expect((await me(tokens.accessToken)).status).toBe(200);
    return { header: decode(head), body, sig };
  }

  it.each(['none', 'None', 'NONE', 'nOnE', ''])(
    'refuses alg "%s", unsigned or not',
    async (alg) => {
      const t = await real();
      const input = `${encode({ ...t.header, alg })}.${t.body}`;
      for (const sig of ['', t.sig, hs(realKey, input)]) {
        expect(outcome(await me(`${input}.${sig}`))).toBe('unauthorized');
      }
      expect(outcome(await me(input))).toBe('unauthorized');
    },
  );

  it('refuses RS256, however it is signed', async () => {
    const t = await real();
    const input = `${encode({ ...t.header, alg: 'RS256' })}.${t.body}`;
    const rsa = createSign('sha256').update(input).sign(privateKey, 'base64url');
    // The classic swap uses the public key as the HMAC secret; the api has none to be tricked with.
    for (const sig of [rsa, hs(pem, input), hs(realKey, input)]) {
      expect(outcome(await me(`${input}.${sig}`))).toBe('unauthorized');
    }
  });

  it.each(['HS384', 'HS512', 'ES256', 'hs256'])(
    'refuses %s, even signed with the real key',
    async (alg) => {
      const t = await real();
      const input = `${encode({ ...t.header, alg })}.${t.body}`;
      const hash = { HS384: 'sha384', HS512: 'sha512' }[alg] ?? 'sha256';
      expect(outcome(await me(`${input}.${hs(realKey, input, hash)}`))).toBe('unauthorized');
    },
  );

  it('never takes a key, or where to find one, from the token', async () => {
    const t = await real();
    const jwk = publicKey.export({ format: 'jwk' });
    for (const extra of [
      { jwk },
      { jwk: { kty: 'oct', k: encode('attacker') } },
      { jku: 'https://example.com/keys.json' },
      { kid: '../../../dev/null' },
      { kid: '' },
      { kid: null },
      { kid: '__proto__' },
    ]) {
      const input = `${encode({ ...t.header, ...extra })}.${t.body}`;
      for (const key of ['attacker', '', pem]) {
        expect(outcome(await me(`${input}.${hs(key, input)}`))).toBe('unauthorized');
      }
    }
  });
});

describe('time (60 s of clock-skew leeway, auth-sessions.md §4.1)', () => {
  it('an access token works for 30 minutes and 59 seconds, and a refresh replaces it', async () => {
    const start = h.clock.now().toISOString();
    const { tokens, deviceId } = await h.signIn(PHONE);
    h.clock.set(start);
    h.clock.advance(31 * MINUTE - 1000);
    expect(outcome(await me(tokens.accessToken))).toBe(200);
    h.clock.advance(1000);
    expect(outcome(await me(tokens.accessToken))).toBe('token_expired');
    const next = await refresh(tokens.refreshToken, deviceId);
    expect(outcome(await me(next.body.accessToken))).toBe(200);
  });

  it('a token issued ahead of this server’s clock works up to 60 s, and not beyond', async () => {
    const issuedAt = h.clock.now().getTime();
    const { tokens } = await h.signIn(PHONE);
    const at = (ms: number) => h.clock.set(new Date(issuedAt + ms).toISOString());
    at(-60_000);
    expect(outcome(await me(tokens.accessToken))).toBe(200);
    at(-61_000);
    expect(outcome(await me(tokens.accessToken))).toBe('unauthorized');
  });

  it('an expired token can’t be stretched by editing its times', async () => {
    const { tokens } = await h.signIn(PHONE);
    h.clock.advance(60 * MINUTE);
    const [head, body, sig] = tokens.accessToken.split('.') as [string, string, string];
    const now = Math.floor(h.clock.now().getTime() / 1000);
    const longer = encode({ ...decode(body), iat: now, exp: now + 1800 });
    expect(outcome(await me(`${head}.${longer}.${sig}`))).toBe('unauthorized');
  });
});

describe('a refresh token used twice', () => {
  it('revokes the whole family, every generation of it, and tells the audit log', async () => {
    const first = await h.signIn(PHONE);
    const generations = [first.tokens as { accessToken: string; refreshToken: string }];
    for (let i = 0; i < 3; i++) {
      const next = await refresh(generations.at(-1)!.refreshToken, first.deviceId);
      generations.push(next.body);
      h.clock.advance(MINUTE);
    }
    expect(outcome(await refresh(generations[1]!.refreshToken, first.deviceId))).toBe(
      'refresh_reused',
    );
    for (const { accessToken, refreshToken } of generations) {
      expect(outcome(await me(accessToken))).toBe('session_revoked');
      expect(outcome(await refresh(refreshToken, first.deviceId))).toBe('session_revoked');
    }
    expect(await liveSessions(first.user.id)).toHaveLength(0);
    expect(await h.db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it('leaves another member alone', async () => {
    const other = await h.signIn('+919811111111');
    const victim = await h.signIn(PHONE);
    await refresh(victim.tokens.refreshToken, victim.deviceId);
    await refresh(victim.tokens.refreshToken, uuid());
    expect(outcome(await me(victim.tokens.accessToken))).toBe('session_revoked');
    expect(outcome(await me(other.tokens.accessToken))).toBe(200);
  });
});

describe('two refreshes racing from one phone', () => {
  it.each([2, 5])('%i at once: the member stays signed in, on one live session', async (n) => {
    const member = await h.signIn(PHONE);
    const answers = await Promise.all(
      Array.from({ length: n }, () => refresh(member.tokens.refreshToken, member.deviceId)),
    );
    expect(answers.map(outcome)).toEqual(Array(n).fill(200));
    const works = await Promise.all(answers.map((a) => me(a.body.accessToken)));
    expect(works.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await liveSessions(member.user.id)).toHaveLength(1);
    // Not theft, so nobody is alerted.
    expect(await h.db.select().from(schema.auditLog)).toHaveLength(0);
  });
});

/**
 * Ending a session must also end the one a refresh is making at that moment. The device row is
 * held so the refresh stops half-way: it has its old session's row, and the new one isn't there yet.
 */
describe('a refresh in flight while the session is being ended', () => {
  type Member = Awaited<ReturnType<typeof h.signIn>>;

  async function waitingInPostgres(n: number) {
    await expect
      .poll(async () => {
        const { rows } = await h.pool.query<{ n: number }>(
          `select count(*)::int as n from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`,
        );
        return rows[0]!.n;
      })
      .toBe(n);
  }

  async function duringRefresh(member: Member, token: string, end: () => Promise<unknown>) {
    const holder = await h.pool.connect();
    try {
      await holder.query('begin');
      await holder.query('select 1 from devices where install_id = $1 for update', [
        member.deviceId,
      ]);
      const inFlight = refresh(token, member.deviceId);
      await waitingInPostgres(1);
      const ending = end();
      await waitingInPostgres(2);
      await holder.query('commit');
      const [refreshed, ended] = await Promise.all([inFlight, ending]);
      return { refreshed, ended };
    } finally {
      holder.release();
    }
  }

  async function expectSignedOut(member: Member, refreshed: { body: Member['tokens'] }) {
    expect(await liveSessions(member.user.id)).toHaveLength(0);
    if (refreshed.body.accessToken) {
      expect(outcome(await me(refreshed.body.accessToken))).toBe('session_revoked');
    }
  }

  it('reuse detection: the thief’s newest token dies with the family', async () => {
    const member = await h.signIn(PHONE);
    const newer = await refresh(member.tokens.refreshToken, member.deviceId);
    h.clock.advance(61_000);
    const { refreshed, ended } = await duringRefresh(member, newer.body.refreshToken, () =>
      refresh(member.tokens.refreshToken, member.deviceId),
    );
    expect(outcome(ended as Awaited<ReturnType<typeof refresh>>)).toBe('refresh_reused');
    await expectSignedOut(member, refreshed);
  });

  it('logout', async () => {
    const member = await h.signIn(PHONE);
    const { refreshed, ended } = await duringRefresh(member, member.tokens.refreshToken, () =>
      h.call('POST', '/auth/logout', { token: member.tokens.accessToken }),
    );
    expect(ended).toMatchObject({ status: 204 });
    await expectSignedOut(member, refreshed);
  });

  it('support signs the member out everywhere', async () => {
    const member = await h.signIn(PHONE);
    const as = await h.addStaff('support');
    const { refreshed, ended } = await duringRefresh(member, member.tokens.refreshToken, () =>
      h.adminCall('POST', `/admin/users/${member.user.id}/sessions/revoke`, {
        as,
        body: { reason: 'Phone reported stolen' },
      }),
    );
    expect(ended).toMatchObject({ status: 204 });
    await expectSignedOut(member, refreshed);
  });

  it('signing in on another phone', async () => {
    const member = await h.signIn(PHONE);
    const { refreshed, ended } = await duringRefresh(member, member.tokens.refreshToken, () =>
      h.signIn(PHONE),
    );
    const newPhone = ended as Member;
    expect(outcome(await me(refreshed.body.accessToken))).toBe('session_revoked');
    expect(outcome(await me(newPhone.tokens.accessToken))).toBe(200);
    expect(await liveSessions(member.user.id)).toHaveLength(1);
  });
});

/** Rotating the signing key (secret-rotation.md §2): three api revisions over one database. */
describe('a token signed with the previous key', () => {
  const NEW_KEY = 'newnewnewnewnewnewnewnewnewnewnewnewnewnewnewnewnewnewnewnewnew1';
  const revision = (env: Record<string, string>) => {
    const app = createApp(
      buildDeps({
        config: testConfig(env),
        db: h.db,
        logger: h.deps.logger,
        clock: h.clock,
        otpSender: h.sender,
        attestation: new TestAttestationVerifier('test'),
        exportStore: null,
      }),
    );
    return async (token: string) => {
      const res = await app.request('/me', { headers: { authorization: `Bearer ${token}` } });
      return outcome({
        status: res.status,
        body: (await res.json()) as { error?: { code: string } },
      });
    };
  };
  const rotating = revision({
    JWT_SIGNING_KEY: NEW_KEY,
    JWT_SIGNING_KEY_PREVIOUS: TEST_ENV.JWT_SIGNING_KEY,
  });
  const rotated = revision({ JWT_SIGNING_KEY: NEW_KEY });

  it('works while the previous key is mapped, and not once it is retired', async () => {
    const { tokens } = await h.signIn(PHONE);
    expect(await rotating(tokens.accessToken)).toBe(200);
    // Also what a leaked key gets: the runbook leaves the previous key out.
    expect(await rotated(tokens.accessToken)).toBe('unauthorized');
  });

  it('still expires, and still ends with its session', async () => {
    const { tokens } = await h.signIn(PHONE);
    h.clock.advance(31 * MINUTE);
    expect(await rotating(tokens.accessToken)).toBe('token_expired');

    const other = await h.signIn('+919811111111');
    await h.call('POST', '/auth/logout', { token: other.tokens.accessToken });
    expect(await rotating(other.tokens.accessToken)).toBe('session_revoked');
  });

  it('can’t name the new key: the key id picks the key, and the signature must match it', async () => {
    const { tokens } = await h.signIn(PHONE);
    const [head, body] = tokens.accessToken.split('.') as [string, string];
    const kid = (secret: string) =>
      createHmac('sha256', deriveKey(secret, 'jwt'))
        .update('key-id')
        .digest()
        .subarray(0, 6)
        .toString('hex');
    const input = `${encode({ ...decode(head), kid: kid(NEW_KEY) })}.${body}`;
    const old = deriveKey(TEST_ENV.JWT_SIGNING_KEY, 'jwt');
    expect(await rotating(`${input}.${hs(old, input)}`)).toBe('unauthorized');
  });
});
