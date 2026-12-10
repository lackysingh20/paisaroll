import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';
import type { Clock } from '../core/clock';
import { errors } from '../core/errors';

/**
 * Verifies Identity-Aware Proxy's signed header, `x-goog-iap-jwt-assertion` (auth-sessions §8;
 * https://docs.cloud.google.com/iap/docs/signed-headers-howto). ES256 over Google's published JWKs,
 * `iss`, `aud = IAP_AUDIENCE`, `exp` and `iat` with 30 s skew. Every failure is a 401 with no
 * detail. The unsigned `x-goog-authenticated-user-*` headers are never read.
 */
export const IAP_HEADER = 'x-goog-iap-jwt-assertion';
export const IAP_ISSUER = 'https://cloud.google.com/iap';
export const IAP_JWKS_URL = 'https://www.gstatic.com/iap/verify/public_key-jwk';
const SKEW_S = 30;
/** PROPOSED: an unknown `kid` refetches the key set at most once a minute. */
const REFETCH_MIN_MS = 60_000;

export interface IapIdentity {
  /** Stable Google account ID (`sub`, e.g. "accounts.google.com:1234"). */
  sub: string;
  /** For display and first-time binding only. */
  email: string;
}

export interface IapVerifier {
  verify(assertion: string): Promise<IapIdentity>;
}

export type FetchJwks = () => Promise<{ keys: JsonWebKey[] }>;

export const fetchGoogleJwks: FetchJwks = async () => {
  const res = await fetch(IAP_JWKS_URL, { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`IAP key fetch failed: ${res.status}`);
  return (await res.json()) as { keys: JsonWebKey[] };
};

function decodeJson(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function createIapVerifier(options: {
  audience: string;
  clock: Clock;
  fetchJwks?: FetchJwks;
}): IapVerifier {
  const { audience, clock } = options;
  const fetchJwks = options.fetchJwks ?? fetchGoogleJwks;
  let keys = new Map<string, KeyObject>();
  let fetchedAt = Number.NEGATIVE_INFINITY;
  let inflight: Promise<void> | null = null;

  async function refresh() {
    inflight ??= (async () => {
      try {
        const set = await fetchJwks();
        const next = new Map<string, KeyObject>();
        for (const jwk of set.keys) {
          if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.kid !== 'string') continue;
          next.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
        }
        keys = next;
        fetchedAt = clock.now().getTime();
      } finally {
        inflight = null;
      }
    })();
    await inflight;
  }

  async function keyFor(kid: string): Promise<KeyObject | undefined> {
    const known = keys.get(kid);
    if (known) return known;
    if (clock.now().getTime() - fetchedAt < REFETCH_MIN_MS) return undefined;
    try {
      await refresh();
    } catch {
      return undefined;
    }
    return keys.get(kid);
  }

  return {
    async verify(assertion) {
      const parts = assertion.split('.');
      if (parts.length !== 3) throw errors.unauthorized();
      const [h, p, s] = parts as [string, string, string];
      const header = decodeJson(h);
      const claims = decodeJson(p);
      if (!header || !claims) throw errors.unauthorized();
      if (header.alg !== 'ES256' || typeof header.kid !== 'string') throw errors.unauthorized();

      const key = await keyFor(header.kid);
      if (!key) throw errors.unauthorized();
      const signature = Buffer.from(s, 'base64url');
      if (signature.length !== 64) throw errors.unauthorized();
      const valid = verify(
        'sha256',
        Buffer.from(`${h}.${p}`),
        { key, dsaEncoding: 'ieee-p1363' },
        signature,
      );
      if (!valid) throw errors.unauthorized();

      const now = clock.now().getTime() / 1000;
      const { iss, aud, exp, iat, sub, email } = claims;
      if (iss !== IAP_ISSUER || aud !== audience) throw errors.unauthorized();
      if (typeof exp !== 'number' || exp + SKEW_S < now) throw errors.unauthorized();
      if (typeof iat !== 'number' || iat - SKEW_S > now) throw errors.unauthorized();
      if (typeof sub !== 'string' || !sub || typeof email !== 'string' || !email) {
        throw errors.unauthorized();
      }
      return { sub, email };
    },
  };
}
