import { listBadges as listBadgesRoute } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { listBadges } from './service';

export function registerBadgeRoutes(app: Router, deps: AppDeps) {
  app.openapi(listBadgesRoute, async (c) => {
    return c.json(await listBadges(deps.db, authOf(c).userId), 200);
  });
}
