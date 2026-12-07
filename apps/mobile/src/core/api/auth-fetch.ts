import type { components } from './schema';

type TokenPair = components['schemas']['TokenPair'];

/** What the app keeps between launches. */
export interface StoredSession {
  accessToken: string;
  /** Epoch ms. */
  accessExpiresAt: number;
  refreshToken: string;
}

export interface TokenStore {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

export interface AuthFetchDeps {
  baseUrl: string;
  store: TokenStore;
  getDeviceId: () => string;
  fetch: (request: Request) => Promise<Response>;
  now: () => number;
  /** Called once when the server rejects the refresh token: the user must sign in again. */
  onSignedOut: () => void;
}

/**
 * Routes that take no bearer token (api.md rule 5). `public-routes.test.ts` keeps this list in
 * step with the operations that have no `security` in openapi.json.
 */
export const PUBLIC_ROUTES: readonly string[] = [
  'GET /health',
  'GET /config',
  'POST /auth/otp/send',
  'POST /auth/otp/verify',
  'POST /auth/refresh',
  'POST /webhooks/revenuecat',
  'POST /metrics/funnel',
  'POST /web/privacy/delete/otp',
  'POST /web/privacy/delete',
];

/** Refresh early when the access token has less than this left. */
const REFRESH_MARGIN_MS = 60_000;

export function sessionFromTokens(tokens: TokenPair, now: number): StoredSession {
  return {
    accessToken: tokens.accessToken,
    accessExpiresAt: now + tokens.accessTokenExpiresInSeconds * 1000,
    refreshToken: tokens.refreshToken,
  };
}

function withBearer(request: Request, token: string): Request {
  const headers = new Headers(request.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return new Request(request, { headers });
}

/**
 * The `fetch` given to openapi-fetch. Adds the bearer token, refreshes it when it's about to
 * expire or the server answers 401, and retries the request once.
 *
 * The refresh token rotates on every use and reusing an old one revokes the whole session
 * (RFC 9700 reuse detection), so only one refresh ever runs at a time; every other request waits
 * for it.
 */
export function createAuthFetch(deps: AuthFetchDeps) {
  const basePath = new URL(deps.baseUrl).pathname.replace(/\/$/, '');
  let inFlight: Promise<StoredSession | null> | null = null;

  function isPublic(request: Request): boolean {
    const path = new URL(request.url).pathname.slice(basePath.length);
    return PUBLIC_ROUTES.includes(`${request.method} ${path}`);
  }

  async function doRefresh(used: StoredSession): Promise<StoredSession | null> {
    // Another request may already have rotated the tokens.
    const current = await deps.store.load();
    if (!current) return null;
    if (
      current.accessToken !== used.accessToken &&
      current.accessExpiresAt - deps.now() > REFRESH_MARGIN_MS
    ) {
      return current;
    }
    const response = await deps.fetch(
      new Request(`${deps.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken, deviceId: deps.getDeviceId() }),
      }),
    );
    if (response.ok) {
      const next = sessionFromTokens((await response.json()) as TokenPair, deps.now());
      await deps.store.save(next);
      return next;
    }
    if (response.status === 400 || response.status === 401) {
      await deps.store.clear();
      deps.onSignedOut();
      return null;
    }
    throw new Error(`Token refresh failed with status ${response.status}`);
  }

  function refresh(used: StoredSession): Promise<StoredSession | null> {
    inFlight ??= doRefresh(used).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return async function authFetch(request: Request): Promise<Response> {
    if (isPublic(request)) return deps.fetch(request);

    let session = await deps.store.load();
    if (!session) return deps.fetch(request);

    if (session.accessExpiresAt - deps.now() <= REFRESH_MARGIN_MS) {
      const renewed = await refresh(session);
      if (!renewed) return deps.fetch(request);
      session = renewed;
    }

    const retry = request.clone();
    const response = await deps.fetch(withBearer(request, session.accessToken));
    if (response.status !== 401) return response;

    const renewed = await refresh(session);
    if (!renewed) return response;
    return deps.fetch(withBearer(retry, renewed.accessToken));
  };
}
