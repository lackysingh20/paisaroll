import { logout as logoutRoute, refreshTokens, sendOtp, verifyOtp } from '@paisaroll/contracts';
import { authOf, optionalAuth } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { AUTH_LIMITS } from '../../core/policy';
import { enforceLimit } from '../../core/rate-limit';
import { sendOtp as send } from './otp-service';
import { logout, refreshSession } from './session-service';
import { verifyOtp as verify } from './sign-in';

export function registerAuthRoutes(app: Router, deps: AppDeps) {
  app.use(sendOtp.path, optionalAuth(deps));
  app.openapi(sendOtp, async (c) => {
    const body = c.req.valid('json');
    const result = await send(deps, body, { ip: c.get('clientIp'), auth: c.get('auth') });
    return c.json(result, 202);
  });

  app.openapi(verifyOtp, async (c) => {
    const result = await verify(deps, c.req.valid('json'), {
      ip: c.get('clientIp'),
      requestId: c.get('requestId'),
    });
    c.get('log').userId = result.user.id;
    return c.json(result, 200);
  });

  app.openapi(refreshTokens, async (c) => {
    const body = c.req.valid('json');
    const ip = c.get('clientIp');
    await enforceLimit(
      deps.db,
      deps.clock,
      `refresh:device:${deps.keyHash(body.deviceId)}`,
      AUTH_LIMITS.refreshPerDevice,
    );
    if (ip) {
      await enforceLimit(
        deps.db,
        deps.clock,
        `refresh:ip:${deps.keyHash(ip)}`,
        AUTH_LIMITS.refreshPerIp,
      );
    }
    return c.json(await refreshSession(deps, body), 200);
  });

  app.openapi(logoutRoute, async (c) => {
    await logout(deps, authOf(c));
    return c.body(null, 204);
  });
}
