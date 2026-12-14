import { getCategoryMap, setCategoryMap } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { currentCycleStart } from '../tracker';
import { lockUser } from '../tracker/lock';
import { categoryMapBody, getRemaps, replaceRemaps } from './service';

export function registerCategoryRoutes(app: Router, deps: AppDeps) {
  app.openapi(getCategoryMap, async (c) => {
    const { userId } = authOf(c);
    const remaps = await getRemaps(deps.db, userId);
    return c.json(categoryMapBody(remaps, await currentCycleStart(deps, deps.db, userId)), 200);
  });

  // Applies from the current cycle; closed cycles keep the map they closed with (categories.md §5).
  app.openapi(setCategoryMap, async (c) => {
    const { userId } = authOf(c);
    const { remaps } = c.req.valid('json');
    const saved = await deps.db.transaction(async (tx) => {
      await lockUser(tx, userId);
      return replaceRemaps(tx, userId, remaps, deps.clock.now());
    });
    return c.json(categoryMapBody(saved, await currentCycleStart(deps, deps.db, userId)), 200);
  });
}
