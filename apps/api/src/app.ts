import { appRoutes, getHealth } from '@paisaroll/contracts';
import type { AdminRouter } from './admin/http';
import { allowedDuringDeletionWait, requireAuth } from './core/auth';
import type { AdminBaseDeps, AppDeps } from './core/deps';
import { createRouter, notFound, onError, requestContext } from './core/http';
import type { Logger } from './core/logger';
import { guardSecuredRoutes } from './core/router';
import { requireTaskToken, type TaskTokenVerifier } from './core/tasks-oidc';
import { registerAuthRoutes } from './modules/auth/routes';
import { registerBillingRoutes } from './modules/billing/routes';
import { registerConfigRoutes } from './modules/config/routes';
import { registerConsentRoutes } from './modules/consents/routes';
import { registerDeviceRoutes } from './modules/devices/routes';
import { registerMetricsRoutes } from './modules/metrics/routes';
import { registerPrivacyRoutes } from './modules/privacy';
import { registerUserRoutes } from './modules/users/routes';

/** The app API (api.paisaroll.com). Modules mount their routes here as WS2 and WS6 build them. */
export function createApp(deps: AppDeps) {
  const app = createRouter();
  app.use('*', requestContext(deps.logger));
  app.onError(onError(deps.logger));
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  guardSecuredRoutes(app, appRoutes, (route) =>
    requireAuth(deps, { duringDeletionWait: allowedDuringDeletionWait(route) }),
  );

  registerAuthRoutes(app, deps);
  registerUserRoutes(app, deps);
  registerConsentRoutes(app, deps);
  registerDeviceRoutes(app, deps);
  registerMetricsRoutes(app, deps);
  registerPrivacyRoutes(app, deps);
  registerConfigRoutes(app, deps);
  registerBillingRoutes(app, deps);

  app.notFound((c) => c.json(notFound(c.get('requestId')), 404));
  return app;
}

/**
 * admin-api (admin.paisaroll.com, behind IAP). WS10's routes arrive as `adminRoutes`
 * (`createAdminRoutes(deps)`, which checks the IAP assertion on every /admin request).
 */
export function createAdminApp(deps: Pick<AdminBaseDeps, 'logger'>, adminRoutes?: AdminRouter) {
  const app = createRouter();
  app.use('*', requestContext(deps.logger));
  app.onError(onError(deps.logger));
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  if (adminRoutes) app.route('/', adminRoutes);
  app.notFound((c) => c.json(notFound(c.get('requestId')), 404));
  return app;
}

/**
 * worker: the Cloud Tasks target (push fan-out, exports, parse jobs). Not public. Every route but
 * /health needs Cloud Tasks' OIDC token (WS2 brief M2 step 14).
 */
export function createWorkerApp(deps: { logger: Logger; verifyTask: TaskTokenVerifier }) {
  const app = createRouter();
  app.use('*', requestContext(deps.logger));
  app.onError(onError(deps.logger));
  app.use('*', requireTaskToken(deps.verifyTask));
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.notFound((c) => c.json(notFound(c.get('requestId')), 404));
  return app;
}
