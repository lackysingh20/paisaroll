import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Clock } from './clock';
import { deriveKey } from './crypto';
import { errors } from './errors';

/**
 * Access tokens (ADR 0200): HS256 JWTs, 30 minutes. Only the api mints and verifies them, so a
 * shared key is enough. `kid` names the key by fingerprint; during a rotation the api signs with
 * JWT_SIGNING_KEY and still verifies JWT_SIGNING_KEY_PREVIOUS. No personal data in the claims.
 */
export const ACCESS_TOKEN_TTL_SECONDS = 30 * 60;
const ISSUER = 'https://api.paisaroll.com';
const AUDIENCE = 'paisaroll-app';
const LEEWAY_SECONDS = 60;

export interface AccessClaims {
  /** User id. */
  sub: string;
  /** Session row id (`sessions.id`) behind this token. */
  sid: string;
  /** The app's install id (`devices.install_id`). */
  did: string;
}

interface Key {
  kid: string;
  key: Buffer;
}

function toKey(secret: string): Key {
  const key = deriveKey(secret, 'jwt');
  const kid = createHmac('sha256', key).update('key-id').digest().subarray(0, 6).toString('hex');
  return { kid, key };
}

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function signature(key: Buffer, input: string): Buffer {
  return createHmac('sha256', key).update(input).digest();
}

export function createJwt(options: {
  current: string;
  previous?: string | undefined;
  clock: Clock;
}) {
  const current = toKey(options.current);
  const keys = new Map<string, Key>([[current.kid, current]]);
  if (options.previous) {
    const previous = toKey(options.previous);
    keys.set(previous.kid, previous);
  }

  return {
    sign(claims: AccessClaims): string {
      const iat = Math.floor(options.clock.now().getTime() / 1000);
      const header = b64({ alg: 'HS256', typ: 'JWT', kid: current.kid });
      const payload = b64({
        iss: ISSUER,
        aud: AUDIENCE,
        ...claims,
        iat,
        exp: iat + ACCESS_TOKEN_TTL_SECONDS,
      });
      const input = `${header}.${payload}`;
      return `${input}.${signature(current.key, input).toString('base64url')}`;
    },

    /** Returns the claims, or throws 401 `unauthorized` / `token_expired`. */
    verify(token: string): AccessClaims {
      const parts = token.split('.');
      if (parts.length !== 3) throw errors.unauthorized();
      const [h, p, s] = parts as [string, string, string];
      const header = parseJson(h);
      if (header?.alg !== 'HS256' || typeof header.kid !== 'string') throw errors.unauthorized();
      const key = keys.get(header.kid);
      if (!key) throw errors.unauthorized();
      const expected = signature(key.key, `${h}.${p}`);
      const given = Buffer.from(s, 'base64url');
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        throw errors.unauthorized();
      }
      const claims = parseJson(p);
      if (
        !claims ||
        claims.iss !== ISSUER ||
        claims.aud !== AUDIENCE ||
        typeof claims.sub !== 'string' ||
        typeof claims.sid !== 'string' ||
        typeof claims.did !== 'string' ||
        typeof claims.exp !== 'number' ||
        typeof claims.iat !== 'number'
      ) {
        throw errors.unauthorized();
      }
      const now = options.clock.now().getTime() / 1000;
      if (claims.iat > now + LEEWAY_SECONDS) throw errors.unauthorized();
      if (claims.exp + LEEWAY_SECONDS <= now) throw errors.tokenExpired();
      return { sub: claims.sub, sid: claims.sid, did: claims.did };
    },
  };
}
export type Jwt = ReturnType<typeof createJwt>;

function parseJson(segment: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
