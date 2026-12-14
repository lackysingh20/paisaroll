import { createPublicKey, verify as verifySignature, type KeyObject } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import type { Clock } from './clock';
import { errors } from './errors';
import type { HonoEnv } from './http';

/**
 * Cloud Tasks calls the worker with a Google-signed OIDC ID token (RS256) for the tasks-invoker
 * service account. Cloud Run's IAM already admits only that account; the worker checks the token
 * again on every route (WS2 brief M2 step 14). node:crypto only, no new dependency.
 */
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const SKEW_S = 30;
/** An unknown key id triggers at most one JWKS fetch a minute. */
const REFETCH_MS = 60 * 1000;

export type Jwk = { kid?: string; kty?: string; n?: string; e?: string };
export type FetchJwks = () => Promise<Jwk[]>;

async function fetchGoogleJwks(): Promise<Jwk[]> {
  const res = await fetch(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`jwks status ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  return body.keys ?? [];
}

export interface TaskTokenVerifierOptions {
  /** The worker's URL: the audience every task is created with. */
  audience: string;
  /** The tasks-invoker service account. */
  email: string;
  clock: Clock;
  fetchJwks?: FetchJwks;
}

export type TaskTokenVerifier = (token: string) => Promise<void>;

function decodePart(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  if (typeof value !== 'object' || value === null) throw new Error('not an object');
  return value as Record<string, unknown>;
}

export function createTaskTokenVerifier(options: TaskTokenVerifierOptions): TaskTokenVerifier {
  const fetchJwks = options.fetchJwks ?? fetchGoogleJwks;
  let keys = new Map<string, KeyObject>();
  let fetchedAt = -Infinity;

  async function keyFor(kid: string): Promise<KeyObject | undefined> {
    const known = keys.get(kid);
    if (known) return known;
    const now = options.clock.now().getTime();
    if (now - fetchedAt < REFETCH_MS) return undefined;
    fetchedAt = now;
    const next = new Map<string, KeyObject>();
    for (const jwk of await fetchJwks()) {
      if (jwk.kty !== 'RSA' || !jwk.kid || !jwk.n || !jwk.e) continue;
      next.set(
        jwk.kid,
        createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' }),
      );
    }
    keys = next;
    return keys.get(kid);
  }

  return async (token) => {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) throw new Error('not a JWT');
      const [h, p, s] = parts as [string, string, string];
      const header = decodePart(h);
      if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('alg or kid');
      const key = await keyFor(header.kid);
      if (!key) throw new Error('unknown kid');
      const signed = Buffer.from(`${h}.${p}`);
      if (!verifySignature('RSA-SHA256', signed, key, Buffer.from(s, 'base64url'))) {
        throw new Error('signature');
      }
      const claims = decodePart(p);
      const now = options.clock.now().getTime() / 1000;
      const ok =
        typeof claims.iss === 'string' &&
        ISSUERS.has(claims.iss) &&
        claims.aud === options.audience &&
        claims.email === options.email &&
        claims.email_verified === true &&
        typeof claims.exp === 'number' &&
        claims.exp > now - SKEW_S &&
        typeof claims.iat === 'number' &&
        claims.iat <= now + SKEW_S;
      if (!ok) throw new Error('claims');
    } catch {
      // Fail closed, including when Google's keys can't be fetched.
      throw errors.unauthorized();
    }
  };
}

/** Every worker route except /health (Cloud Run's probes carry no token). */
export function requireTaskToken(verify: TaskTokenVerifier): MiddlewareHandler<HonoEnv> {
  return async (c, next) => {
    if (c.req.path === '/health') return next();
    const match = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '');
    if (!match?.[1]) throw errors.unauthorized();
    await verify(match[1]);
    await next();
  };
}
