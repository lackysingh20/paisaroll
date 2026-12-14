import { appRoutes, getHealth } from '@paisaroll/contracts';
import { requireAuth } from './core/auth';
import type { AppDeps } from './core/deps';
import { createRouter, notFound, onError, requestContext } from './core/http';
import { guardSecuredRoutes } from './core/router';
import { registerAssessmentRoutes } from './modules/assessment';
import { registerAuthRoutes } from './modules/auth/routes';
import { registerBadgeRoutes } from './modules/badges';
import { registerBillRoutes } from './modules/bills';
import { registerCategoryRoutes } from './modules/categories';
import { registerCoinRoutes } from './modules/coins';
import { registerConsentRoutes } from './modules/consents/routes';
import { registerDeviceRoutes } from './modules/devices/routes';
import { registerEntryRoutes } from './modules/entries';
import { registerGoalRoutes } from './modules/goals';
import { registerPlanRoutes } from './modules/plan';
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
  guardSecuredRoutes(app, appRoutes, requireAuth(deps));

  registerAuthRoutes(app, deps);
  registerUserRoutes(app, deps);
  registerConsentRoutes(app, deps);
  registerDeviceRoutes(app, deps);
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

  app.notFound((c) => c.json(notFound(c.get('requestId')), 404));
  return app;
}

/** admin-api (admin.paisaroll.com, behind IAP). WS10 mounts the /admin routes here. */
export function createAdminApp() {
  const app = createRouter();
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.notFound((c) => c.json(notFound(), 404));
  return app;
}

/** worker: the Cloud Tasks target (push fan-out, exports, parse jobs). Not public. */
export function createWorkerApp() {
  const app = createRouter();
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.notFound((c) => c.json(notFound(), 404));
  return app;
}
