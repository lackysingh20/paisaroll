import {
  getTrackerProfile as getTrackerProfileRoute,
  getTrackerSummary,
  listCycles as listCyclesRoute,
  saveTrackerProfile as saveTrackerProfileRoute,
  updateBalance as updateBalanceRoute,
} from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import { pageOfList } from '../../core/paging';
import type { Router } from '../../core/router';
import {
  getTrackerProfile,
  listCycles,
  saveTrackerProfile,
  trackerSummary,
  updateBalance,
} from './service';

export function registerTrackerRoutes(app: Router, deps: AppDeps) {
  app.openapi(getTrackerProfileRoute, async (c) => {
    return c.json(await getTrackerProfile(deps.db, authOf(c).userId), 200);
  });

  app.openapi(saveTrackerProfileRoute, async (c) => {
    return c.json(await saveTrackerProfile(deps, authOf(c).userId, c.req.valid('json')), 200);
  });

  app.openapi(getTrackerSummary, async (c) => {
    return c.json(await trackerSummary(deps, deps.db, authOf(c).userId), 200);
  });

  app.openapi(updateBalanceRoute, async (c) => {
    const { amountPaise } = c.req.valid('json');
    return c.json(await updateBalance(deps, authOf(c).userId, amountPaise), 200);
  });

  app.openapi(listCyclesRoute, async (c) => {
    const { cycles } = await listCycles(deps, deps.db, authOf(c).userId);
    const { rows, nextCursor } = pageOfList(cycles, c.req.valid('query'), ['desc'], (x) => [
      x.start,
    ]);
    return c.json({ cycles: rows, nextCursor }, 200);
  });
}
