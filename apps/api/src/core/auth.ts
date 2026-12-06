import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppDeps } from './deps';
import { errors } from './errors';
import type { AuthContext, HonoEnv } from './http';

const { sessions, devices } = schema;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifies the bearer token and checks its session row on every request (one indexed read), so a
 * revoked session stops working at once (one active device, logout, reuse detection).
 */
async function authenticate(deps: AppDeps, header: string): Promise<AuthContext> {
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match?.[1]) throw errors.unauthorized();
  const claims = deps.jwt.verify(match[1]);
  if (!UUID.test(claims.sid) || !UUID.test(claims.sub)) throw errors.unauthorized();
  const [row] = await deps.db
    .select({
      userId: sessions.userId,
      familyId: sessions.familyId,
      revokedAt: sessions.revokedAt,
      deviceRowId: sessions.deviceId,
      installId: devices.installId,
    })
    .from(sessions)
    .innerJoin(devices, eq(devices.id, sessions.deviceId))
    .where(eq(sessions.id, claims.sid))
    .limit(1);
  if (!row || row.userId !== claims.sub || row.installId !== claims.did) {
    throw errors.unauthorized();
  }
  if (row.revokedAt) throw errors.sessionRevoked();
  return {
    userId: row.userId,
    sessionId: claims.sid,
    familyId: row.familyId,
    deviceRowId: row.deviceRowId,
    installId: row.installId,
  };
}

/** For routes the contract marks `security: bearerAuth`. */
export function requireAuth(deps: AppDeps): MiddlewareHandler<HonoEnv> {
  return async (c, next) => {
    const auth = await authenticate(deps, c.req.header('authorization') ?? '');
    c.set('auth', auth);
    c.get('log').userId = auth.userId;
    await next();
  };
}

/** For routes that take a token only for some inputs (OTP send with a non-login purpose). */
export function optionalAuth(deps: AppDeps): MiddlewareHandler<HonoEnv> {
  return async (c, next) => {
    const header = c.req.header('authorization');
    if (header) {
      const auth = await authenticate(deps, header);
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
