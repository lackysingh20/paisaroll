import { listCycleEntries, pullEntries, pushEntries } from '@paisaroll/contracts';
import type { MiddlewareHandler } from 'hono';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { HonoEnv } from '../../core/http';
import type { Router } from '../../core/router';
import { entryErrors } from './errors';
import { SYNC_POLICY } from './policy';
import { cycleEntries, pullEntries as pull } from './pull';
import { pushEntries as push } from './sync';

/**
 * offline-sync.md §6: 413 batch_too_large over 256 KB or 100 events, so the phone halves the batch
 * rather than treating it as a bug (400). Runs after the token check, before body validation.
 */
const pushSizeGuard: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const text = await c.req.text();
  if (Buffer.byteLength(text, 'utf8') > SYNC_POLICY.maxPushBytes) throw entryErrors.batchTooLarge();
  try {
    const events = (JSON.parse(text) as { events?: unknown }).events;
    if (Array.isArray(events) && events.length > SYNC_POLICY.maxEventsPerPush) {
      throw entryErrors.batchTooLarge();
    }
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e; // malformed JSON is the validator's 400
  }
  await next();
};

export function registerEntryRoutes(app: Router, deps: AppDeps) {
  app.on('POST', '/entries', pushSizeGuard);

  app.openapi(pushEntries, async (c) => {
    return c.json(await push(deps, authOf(c), c.req.valid('json')), 200);
  });

  app.openapi(pullEntries, async (c) => {
    return c.json(await pull(deps, authOf(c).userId, c.req.valid('query')), 200);
  });

  app.openapi(listCycleEntries, async (c) => {
    const { start } = c.req.valid('param');
    return c.json(await cycleEntries(deps, authOf(c).userId, start, c.req.valid('query')), 200);
  });
}
