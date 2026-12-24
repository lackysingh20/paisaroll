import { appRoutes, getHealth } from '@paisaroll/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AdminRouter } from './admin/http';
import { allowedDuringDeletionWait, requireAuth } from './core/auth';
import type { AdminBaseDeps, AppDeps } from './core/deps';
import { createRouter, limitBody, notFound, onError, requestContext } from './core/http';
import type { Logger } from './core/logger';
import { guardSecuredRoutes } from './core/router';
import { requireTaskToken, type TaskTokenVerifier } from './core/tasks-oidc';
import { registerAssessmentRoutes } from './modules/assessment';
import { registerAuthRoutes } from './modules/auth/routes';
import { registerBadgeRoutes } from './modules/badges';
import { registerBillingRoutes } from './modules/billing/routes';
import { registerBillRoutes } from './modules/bills';
import { registerCategoryRoutes } from './modules/categories';
import { registerCheckinRoutes } from './modules/checkins';
import { registerCoinRoutes } from './modules/coins';
import { registerConfigRoutes } from './modules/config/routes';
import { registerConsentRoutes } from './modules/consents/routes';
import { registerDeviceRoutes } from './modules/devices/routes';
import { registerEntryRoutes } from './modules/entries';
import { registerGoalRoutes } from './modules/goals';
import { registerInsightRoutes } from './modules/insights';
import { registerMetricsRoutes } from './modules/metrics/routes';
import { registerNotificationRoutes } from './modules/notifications';
import { registerParserRoutes } from './modules/parser';
import { registerPlanRoutes } from './modules/plan';
import { registerPrivacyRoutes } from './modules/privacy';
import { registerReferralRoutes } from './modules/referrals';
import { registerStatementRoutes } from './modules/statements';
import { registerStreakRoutes } from './modules/streaks';
import { registerThemeRoutes } from './modules/themes';
import { registerTrackerRoutes } from './modules/tracker';
import { registerUserRoutes } from './modules/users/routes';

/** The app API (api.paisaroll.com). Modules mount their routes here as WS2 and WS6 build them. */
export function createApp(deps: AppDeps) {
  const app = createRouter();
  app.use('*', requestContext(deps.logger));
  app.onError(onError(deps.logger));
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.use('*', limitBody(['/entries', '/statements'])); // each has its own limit and error code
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
  registerAssessmentRoutes(app, deps);
  registerPlanRoutes(app, deps);
  registerTrackerRoutes(app, deps);
  registerCategoryRoutes(app, deps);
  registerEntryRoutes(app, deps);
  registerStreakRoutes(app, deps);
  registerCoinRoutes(app, deps);
  registerBadgeRoutes(app, deps);
  registerThemeRoutes(app, deps);
  registerGoalRoutes(app, deps);
  registerBillRoutes(app, deps);
  registerStatementRoutes(app, deps);
  registerReferralRoutes(app, deps);
  registerInsightRoutes(app, deps);
  registerCheckinRoutes(app, deps);
  registerNotificationRoutes(app, deps);
  registerParserRoutes(app, deps);

  app.notFound((c) => c.json(notFound(c.get('requestId')), 404));
  return app;
}

/**
 * security.md §8, "Admin web headers": an admin-api answer is data on the console's own origin, never
 * a page, so if a browser is ever made to open one, it loads nothing and can't be framed. nginx sets
 * the page's own policy.
 */
const dataOnly: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  c.header('X-Content-Type-Options', 'nosniff');
};

/**
 * admin-api (admin.paisaroll.com, behind IAP). WS10's routes arrive as `adminRoutes`
 * (`createAdminRoutes(deps)`, which checks the IAP assertion on every /admin request).
 */
export function createAdminApp(deps: Pick<AdminBaseDeps, 'logger'>, adminRoutes?: AdminRouter) {
  const app = createRouter();
  app.use('*', requestContext(deps.logger), dataOnly);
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
