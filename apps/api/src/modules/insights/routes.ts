import {
  getBucketYear,
  getDayMap,
  getInsightsSummary,
  getMoneyType,
  getMonthlyRead,
  getReportCard,
  getTodayInsight,
  listMonthlyReads,
} from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { monthlyReadFor, monthlyReadsFor } from './monthly-read';
import { dayMapFor, moneyTypeNow, reportCardFor } from './service';
import { insightsSummary } from './summary';
import { todayInsight } from './today';
import { bucketYear } from './year';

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

  app.openapi(getBucketYear, async (c) => {
    return c.json(await bucketYear(deps, authOf(c).userId), 200);
  });

  app.openapi(getMonthlyRead, async (c) => {
    const { cycle } = c.req.valid('query');
    return c.json(await monthlyReadFor(deps, authOf(c).userId, cycle), 200);
  });

  app.openapi(listMonthlyReads, async (c) => {
    return c.json(await monthlyReadsFor(deps, authOf(c).userId), 200);
  });

  app.openapi(getInsightsSummary, async (c) => {
    const { cycle } = c.req.valid('query');
    return c.json(await insightsSummary(deps, authOf(c).userId, cycle), 200);
  });

  app.openapi(getTodayInsight, async (c) => {
    return c.json(await todayInsight(deps, authOf(c).userId), 200);
  });
}
