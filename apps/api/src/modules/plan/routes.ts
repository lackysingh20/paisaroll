import { getCurrentPlan, listPlanHistory } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { currentPlan, planHistory } from './service';

export function registerPlanRoutes(app: Router, deps: AppDeps) {
  app.openapi(getCurrentPlan, async (c) => {
    return c.json(await currentPlan(deps, authOf(c).userId), 200);
  });

  app.openapi(listPlanHistory, async (c) => {
    return c.json(await planHistory(deps, authOf(c).userId, c.req.valid('query')), 200);
  });
}
