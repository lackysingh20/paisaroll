import {
  buyTheme as buyThemeRoute,
  listThemes,
  selectTheme as selectThemeRoute,
} from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { buyTheme, selectTheme, themesOf } from './service';

export function registerThemeRoutes(app: Router, deps: AppDeps) {
  app.openapi(listThemes, async (c) => {
    return c.json(await themesOf(deps.db, authOf(c).userId), 200);
  });

  app.openapi(buyThemeRoute, async (c) => {
    const { theme } = c.req.valid('param');
    const key = c.req.valid('header')['idempotency-key'];
    return c.json(await buyTheme(deps, authOf(c).userId, theme, key), 200);
  });

  app.openapi(selectThemeRoute, async (c) => {
    return c.json(await selectTheme(deps, authOf(c).userId, c.req.valid('json').theme), 200);
  });
}
