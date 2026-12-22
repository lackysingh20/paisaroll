import { buyStreakFreeze as buyStreakFreezeRoute, getStreak } from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { lockUser } from '../tracker/lock';
import { buyStreakFreeze } from './freezes';
import { streakWeek } from './service';

export function registerStreakRoutes(app: Router, deps: AppDeps) {
  // Closes any day not yet closed first, so the streak is right before the 01:00 job exists (M3).
  app.openapi(getStreak, async (c) => {
    const { userId } = authOf(c);
    const body = await deps.db.transaction(async (tx) => {
      await lockUser(tx, userId);
      return streakWeek(tx, deps, userId);
    });
    return c.json(body, 200);
  });

  app.openapi(buyStreakFreezeRoute, async (c) => {
    const key = c.req.valid('header')['idempotency-key'];
    return c.json(await buyStreakFreeze(deps, authOf(c).userId, key), 200);
  });
}
