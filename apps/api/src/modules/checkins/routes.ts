import { completeCheckin as completeRoute, getCurrentCheckin } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { completeCheckin, currentCheckin } from './service';

export function registerCheckinRoutes(app: Router, deps: AppDeps) {
  app.openapi(getCurrentCheckin, async (c) => {
    return c.json(await currentCheckin(deps, authOf(c).userId), 200);
  });

  app.openapi(completeRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await completeCheckin(deps, authOf(c).userId, id), 200);
  });
}
