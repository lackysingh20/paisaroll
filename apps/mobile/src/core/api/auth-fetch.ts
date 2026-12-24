import { isErrorBody, toApiError } from './errors';
import type { components } from './schema';

type TokenPair = components['schemas']['TokenPair'];

/** What the app keeps between launches. */
export interface StoredSession {
  accessToken: string;
  /** Epoch ms. */
  accessExpiresAt: number;
  refreshToken: string;
  /** The signed-in user's id (`Me.id`): names the local database and the telemetry identity. */
  userId: string;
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
  /** Sends one request. `signal` is the caller's, so a cancelled screen stops its request. */
  fetch: (request: Request, signal?: AbortSignal | null) => Promise<Response>;
  now: () => number;
  /**
   * Called once when the server rejects the refresh token: the user must sign in again. `reason`
   * is the server's code, e.g. `session_revoked` (auth-sessions §10); `detail` is the server's
   * `reason` field when it sends one, e.g. `signed_in_elsewhere` after a sign-in on another phone.
   * `detail` is passed only when present.
   */
  onSignedOut: (reason: string, detail?: string) => void;
}

/** The refresh answers that end the session (auth-sessions.md §10). */
const SIGNED_OUT_STATUSES = new Set([400, 401, 403]);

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

/**
 * Public routes that still take the token when there is one: a login code needs none, but the API
 * sends export, delete and phone-change codes only to a signed-in caller (otp-service `sendOtp`).
 */
export const OPTIONAL_BEARER_ROUTES: readonly string[] = ['POST /auth/otp/send'];

/** Refresh early when the access token has less than this left. */
const REFRESH_MARGIN_MS = 60_000;

export function sessionFromTokens(tokens: TokenPair, userId: string, now: number): StoredSession {
  return {
    accessToken: tokens.accessToken,
    accessExpiresAt: now + tokens.accessTokenExpiresInSeconds * 1000,
    refreshToken: tokens.refreshToken,
    userId,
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
    const route = `${request.method} ${path}`;
    return PUBLIC_ROUTES.includes(route) && !OPTIONAL_BEARER_ROUTES.includes(route);
  }

  async function doRefresh(used: StoredSession): Promise<StoredSession | null> {
    // Another request may already have rotated the tokens.
    const current = await deps.store.load();
    if (current?.userId !== used.userId) return null;
    if (
      current.accessToken !== used.accessToken &&
      current.accessExpiresAt - deps.now() > REFRESH_MARGIN_MS
    ) {
      return current;
    }
    // Shared by every waiting request, so no single caller's signal may cancel it.
    const response = await deps.fetch(
      new Request(`${deps.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken, deviceId: deps.getDeviceId() }),
      }),
    );
    // The user may have signed out, or someone else in, while this was on its way: an answer about
    // the old session must not touch what is stored now.
    const ended = async () => (await deps.store.load())?.refreshToken !== current.refreshToken;
    if (response.ok) {
      const tokens = (await response.json()) as TokenPair;
      if (await ended()) return null;
      const next = sessionFromTokens(tokens, current.userId, deps.now());
      await deps.store.save(next);
      return next;
    }
    const body: unknown = await response.json().catch(() => undefined);
    const error = toApiError(response.status, body);
    // Only the api's own refusal: a Wi-Fi sign-in page or a firewall can answer 403 too.
    if (SIGNED_OUT_STATUSES.has(response.status) && isErrorBody(body)) {
      if (await ended()) return null;
      await deps.store.clear();
      const detail = (body as { error?: { reason?: unknown } } | undefined)?.error?.reason;
      if (typeof detail === 'string') deps.onSignedOut(error.code, detail);
      else deps.onSignedOut(error.code);
      return null;
    }
    // A server problem, not a verdict on the session: keep the tokens and report it.
    throw error;
  }

  function refresh(used: StoredSession): Promise<StoredSession | null> {
    inFlight ??= doRefresh(used).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  /** The stored session, refreshed first if the access token is about to expire. */
  async function ensureFresh(): Promise<StoredSession | null> {
    const session = await deps.store.load();
    if (!session || session.accessExpiresAt - deps.now() > REFRESH_MARGIN_MS) return session;
    return refresh(session);
  }

  async function authFetch(request: Request): Promise<Response> {
    const signal = request.signal;
    if (isPublic(request)) return deps.fetch(request, signal);

    const session = await ensureFresh();
    if (!session) return deps.fetch(request, signal);

    const retry = request.clone();
    const response = await deps.fetch(withBearer(request, session.accessToken), signal);
    if (response.status !== 401) return response;

    const renewed = await refresh(session);
    if (!renewed) return response;
    return deps.fetch(withBearer(retry, renewed.accessToken), signal);
  }

  return { fetch: authFetch, ensureFresh };
}
