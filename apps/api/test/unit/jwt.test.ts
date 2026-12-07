import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/core/errors';
import { ACCESS_TOKEN_TTL_SECONDS, createJwt } from '../../src/core/jwt';
import { FakeClock } from '../support/config';

const CURRENT = 'c'.repeat(64);
const PREVIOUS = 'p'.repeat(64);
const CLAIMS = { sub: 'user-1', sid: 'session-1', did: 'device-1' };

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    return err instanceof AppError ? err.code : 'not-an-app-error';
  }
  return undefined;
}

describe('access tokens (HS256, 30 minutes)', () => {
  it('round-trips the claims and carries no personal data', () => {
    const clock = new FakeClock();
    const jwt = createJwt({ current: CURRENT, clock });
    const token = jwt.sign(CLAIMS);
    expect(jwt.verify(token)).toEqual(CLAIMS);
    const header = JSON.parse(Buffer.from(token.split('.')[0]!, 'base64url').toString());
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());
    expect(header).toMatchObject({ alg: 'HS256', typ: 'JWT' });
    expect(Object.keys(payload).sort()).toEqual(['aud', 'did', 'exp', 'iat', 'iss', 'sid', 'sub']);
    expect(payload.exp - payload.iat).toBe(ACCESS_TOKEN_TTL_SECONDS);
    expect(ACCESS_TOKEN_TTL_SECONDS).toBe(1800);
  });

  it('expires 30 minutes after issue, with 60 s of clock-skew leeway', () => {
    const clock = new FakeClock();
    const jwt = createJwt({ current: CURRENT, clock });
    const token = jwt.sign(CLAIMS);
    clock.advance((ACCESS_TOKEN_TTL_SECONDS + 59) * 1000);
    expect(codeOf(() => jwt.verify(token))).toBeUndefined();
    clock.advance(1000);
    expect(codeOf(() => jwt.verify(token))).toBe('token_expired');
  });

  it('rejects tokens issued in the future beyond the leeway', () => {
    const clock = new FakeClock();
    const issuer = createJwt({ current: CURRENT, clock });
    clock.advance(61_000);
    const token = issuer.sign(CLAIMS);
    clock.advance(-61_000);
    expect(codeOf(() => issuer.verify(token))).toBe('unauthorized');
  });

  it('rejects a changed payload or signature, alg "none" and garbage', () => {
    const clock = new FakeClock();
    const jwt = createJwt({ current: CURRENT, clock });
    const [h, p, s] = jwt.sign(CLAIMS).split('.') as [string, string, string];
    const forged = Buffer.from(JSON.stringify({ ...CLAIMS, sub: 'user-2' })).toString('base64url');
    expect(codeOf(() => jwt.verify(`${h}.${forged}.${s}`))).toBe('unauthorized');
    expect(codeOf(() => jwt.verify(`${h}.${p}.${s.slice(0, -2)}AA`))).toBe('unauthorized');
    const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    expect(codeOf(() => jwt.verify(`${none}.${p}.`))).toBe('unauthorized');
    expect(codeOf(() => jwt.verify('not-a-token'))).toBe('unauthorized');
  });

  it('rejects tokens signed with another key', () => {
    const clock = new FakeClock();
    const other = createJwt({ current: 'x'.repeat(64), clock }).sign(CLAIMS);
    expect(codeOf(() => createJwt({ current: CURRENT, clock }).verify(other))).toBe('unauthorized');
  });

  it('keeps verifying the previous key during a rotation, and signs with the new one', () => {
    const clock = new FakeClock();
    const before = createJwt({ current: PREVIOUS, clock }).sign(CLAIMS);
    const rotated = createJwt({ current: CURRENT, previous: PREVIOUS, clock });
    expect(rotated.verify(before)).toEqual(CLAIMS);
    const after = rotated.sign(CLAIMS);
    expect(createJwt({ current: CURRENT, clock }).verify(after)).toEqual(CLAIMS);
    expect(codeOf(() => createJwt({ current: CURRENT, clock }).verify(before))).toBe(
      'unauthorized',
    );
  });
});
