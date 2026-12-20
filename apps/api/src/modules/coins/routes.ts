import { getCoins, listCoinHistory, listPendingCoins } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { lockUser } from '../tracker/lock';
import { istToday } from '../tracker/dates';
import { coinHistory, coinsNow, pendingCoinItems } from './service';

export function registerCoinRoutes(app: Router, deps: AppDeps) {
  app.openapi(getCoins, async (c) => {
    const { userId } = authOf(c);
    const body = await deps.db.transaction(async (tx) => {
      await lockUser(tx, userId);
      return coinsNow(tx, deps, userId);
    });
    return c.json(body, 200);
  });

  app.openapi(listCoinHistory, async (c) => {
    return c.json(await coinHistory(deps.db, authOf(c).userId, c.req.valid('query')), 200);
  });

  app.openapi(listPendingCoins, async (c) => {
    return c.json(await pendingCoinItems(deps.db, authOf(c).userId, istToday(deps.clock)), 200);
  });
}
