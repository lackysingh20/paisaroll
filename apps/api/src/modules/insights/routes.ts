import { getDayMap, getMoneyType, getReportCard } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { dayMapFor, moneyTypeNow, reportCardFor } from './service';

export function registerInsightRoutes(app: Router, deps: AppDeps) {
  app.openapi(getMoneyType, async (c) => {
    return c.json(await moneyTypeNow(deps, authOf(c).userId), 200);
  });

  app.openapi(getReportCard, async (c) => {
    const { cycle } = c.req.valid('query');
    return c.json(await reportCardFor(deps, authOf(c).userId, cycle), 200);
  });

  app.openapi(getDayMap, async (c) => {
    const { cycle } = c.req.valid('query');
    return c.json(await dayMapFor(deps, authOf(c).userId, cycle), 200);
  });
}
