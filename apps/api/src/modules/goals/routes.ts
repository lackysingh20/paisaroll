import {
  createGoal as createGoalRoute,
  createGoalDeposit,
  deleteGoal as deleteGoalRoute,
  listGoalDeposits,
  listGoals as listGoalsRoute,
  updateGoal as updateGoalRoute,
} from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import { pageOfList } from '../../core/paging';
import type { Router } from '../../core/router';
import {
  createDeposit,
  createGoal,
  deleteGoal,
  listDeposits,
  listGoals,
  updateGoal,
} from './service';

/** Goals are online only (offline-sync.md §1). */
export function registerGoalRoutes(app: Router, deps: AppDeps) {
  app.openapi(listGoalsRoute, async (c) => {
    const { goals } = await listGoals(deps, authOf(c).userId);
    const { rows, nextCursor } = pageOfList(
      goals,
      c.req.valid('query'),
      ['asc', 'asc', 'asc'],
      (g) => [g.kind === 'emergency' ? '0' : '1', g.createdAt, g.id],
    );
    return c.json({ goals: rows, nextCursor }, 200);
  });

  app.openapi(createGoalRoute, async (c) => {
    const key = c.req.valid('header')['idempotency-key'];
    return c.json(await createGoal(deps, authOf(c).userId, key, c.req.valid('json')), 201);
  });

  app.openapi(updateGoalRoute, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await updateGoal(deps, authOf(c).userId, id, c.req.valid('json')), 200);
  });

  app.openapi(deleteGoalRoute, async (c) => {
    await deleteGoal(deps, authOf(c).userId, c.req.valid('param').id);
    return c.body(null, 204);
  });

  app.openapi(listGoalDeposits, async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await listDeposits(deps, authOf(c).userId, id, c.req.valid('query')), 200);
  });

  app.openapi(createGoalDeposit, async (c) => {
    const { id } = c.req.valid('param');
    const key = c.req.valid('header')['idempotency-key'];
    const body = c.req.valid('json');
    return c.json(await createDeposit(deps, authOf(c).userId, id, key, body), 201);
  });
}
