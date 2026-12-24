import type { RouteConfig } from '@hono/zod-openapi';
import { cancelDeletion, getMe, logout } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq, isNull } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppDeps } from './deps';
import { errors } from './errors';
import type { AuthContext, HonoEnv } from './http';

const { sessions, devices, users } = schema;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What a `deletion_scheduled` account may still call (owner, conflict log 76; retention.md §7.5):
 * read /me, keep the account, or log out. Everything else is 403 `deletion_scheduled`.
 */
const DELETION_WAIT_ROUTES = new Set(
  [getMe, cancelDeletion, logout].map((r) => `${r.method} ${r.path}`),
);

export function allowedDuringDeletionWait(route: Pick<RouteConfig, 'method' | 'path'>) {
  return DELETION_WAIT_ROUTES.has(`${route.method} ${route.path}`);
}

/**
 * Verifies the bearer token and checks its session row on every request (one indexed read), so a
 * revoked session stops working at once (one active device, logout, reuse detection).
 */
async function authenticate(
  deps: AppDeps,
  header: string,
  duringDeletionWait: boolean,
): Promise<AuthContext> {
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match?.[1]) throw errors.unauthorized();
  const claims = deps.jwt.verify(match[1]);
  if (!UUID.test(claims.sid) || !UUID.test(claims.sub)) throw errors.unauthorized();
  const [row] = await deps.db
    .select({
      userId: sessions.userId,
      familyId: sessions.familyId,
      confirmedAt: sessions.confirmedAt,
      revokedAt: sessions.revokedAt,
      revokedReason: sessions.revokedReason,
      deviceRowId: sessions.deviceId,
      installId: devices.installId,
      userStatus: users.status,
    })
    .from(sessions)
    .innerJoin(devices, eq(devices.id, sessions.deviceId))
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, claims.sid))
    .limit(1);
  if (!row || row.userId !== claims.sub || row.installId !== claims.did) {
    throw errors.unauthorized();
  }
  if (row.revokedAt) throw errors.sessionRevoked(row.revokedReason);
  // The phone has this token pair, so the refresh token before it is no longer a retry
  // (auth-sessions §6, PROPOSED). Once per session row.
  if (!row.confirmedAt) {
    await deps.db
      .update(sessions)
      .set({ confirmedAt: deps.clock.now() })
      .where(and(eq(sessions.id, claims.sid), isNull(sessions.confirmedAt)));
  }
  if (row.userStatus === 'deletion_scheduled' && !duringDeletionWait) {
    throw errors.deletionScheduled();
  }
  return {
    userId: row.userId,
    sessionId: claims.sid,
    familyId: row.familyId,
    deviceRowId: row.deviceRowId,
    installId: row.installId,
  };
}

/** For routes the contract marks `security: bearerAuth`. */
export function requireAuth(
  deps: AppDeps,
  options: { duringDeletionWait?: boolean } = {},
): MiddlewareHandler<HonoEnv> {
  return async (c, next) => {
    const auth = await authenticate(
      deps,
      c.req.header('authorization') ?? '',
      options.duringDeletionWait ?? false,
    );
    c.set('auth', auth);
    c.get('log').userId = auth.userId;
    await next();
  };
}

/**
 * For routes that take a token only for some inputs (OTP send with a non-login purpose). A token
 * from an account in the deletion wait is refused like on any secured route.
 */
export function optionalAuth(deps: AppDeps): MiddlewareHandler<HonoEnv> {
  return async (c, next) => {
    const header = c.req.header('authorization');
    if (header) {
      const auth = await authenticate(deps, header, false);
      c.set('auth', auth);
      c.get('log').userId = auth.userId;
    }
    await next();
  };
}

/** The caller on a bearer route. The middleware guarantees it is set. */
export function authOf(c: Context<HonoEnv>): AuthContext {
  const auth = c.get('auth');
  if (!auth) throw errors.unauthorized();
  return auth;
}
