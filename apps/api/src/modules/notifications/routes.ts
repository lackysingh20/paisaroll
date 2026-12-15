import { getNotificationPrefs, setNotificationPrefs } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { prefsOf, savePrefs } from './prefs';

export function registerNotificationRoutes(app: Router, deps: AppDeps) {
  app.openapi(getNotificationPrefs, async (c) => {
    return c.json(await prefsOf(deps.db, authOf(c).userId), 200);
  });

  app.openapi(setNotificationPrefs, async (c) => {
    const saved = await savePrefs(deps.db, authOf(c).userId, c.req.valid('json'), deps.clock.now());
    return c.json(saved, 200);
  });
}
