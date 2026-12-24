import {
  listCycleEntries,
  pullEntries,
  pushEntries,
  PushEntriesRequest,
  SyncEvent,
  Uuid,
} from '@paisaroll/contracts';
import { z } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import { invalidRequestResponse, type HonoEnv } from '../../core/http';
import type { Router } from '../../core/router';
import { entryErrors } from './errors';
import { SYNC_POLICY } from './policy';
import { cycleEntries, pullEntries as pull } from './pull';
import { pushEntries as push } from './sync';

/**
 * offline-sync.md §6: 413 batch_too_large over 256 KB or 100 events, so the phone halves the batch
 * rather than treating it as a bug (400). Runs after the token check, before body validation.
 */
const pushBytesGuard = bodyLimit({
  maxSize: SYNC_POLICY.maxPushBytes,
  onError: () => {
    throw entryErrors.batchTooLarge();
  },
});
const pushCountGuard: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const text = await c.req.text();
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

/** The push envelope with its events unchecked, and an event's id (G9). */
const Envelope = PushEntriesRequest.extend({ events: z.array(z.unknown()).min(1).max(100) });
const EventId = z.object({ eventId: Uuid });

export function registerEntryRoutes(app: Router, deps: AppDeps) {
  app.on('POST', '/entries', pushBytesGuard, pushCountGuard);

  app.openapi(
    pushEntries,
    async (c) => {
      return c.json(await push(deps, authOf(c), c.req.valid('json')), 200);
    },
    // Conflict-log 107 G9 (offline-sync.md scenarios 18, 23, 24): an event that fails the contract
    // is rejected on its own (invalid_entry) and the rest of the batch applies, in order. A body
    // whose envelope, or any event's id, is broken is still refused whole (400).
    async (result, c) => {
      if (result.success) return;
      const parsed = Envelope.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return invalidRequestResponse(c);
      const { events, ...envelope } = parsed.data;
      const checked = events.map((e) => SyncEvent.safeParse(e));
      if (checked.every((r) => r.success)) return invalidRequestResponse(c);
      const ids = events.map((e) => EventId.safeParse(e));
      if (!ids.every((r) => r.success)) return invalidRequestResponse(c);
      const valid = checked.flatMap((r) => (r.success ? [r.data] : []));
      const applied = await push(deps, authOf(c), { ...envelope, events: valid });
      const byId = new Map(applied.results.map((r) => [r.eventId, r]));
      return c.json(
        {
          ...applied,
          results: ids.map((r, i) =>
            checked[i]!.success
              ? byId.get(r.data!.eventId)!
              : {
                  eventId: r.data!.eventId,
                  status: 'rejected' as const,
                  code: 'invalid_entry' as const,
                },
          ),
        },
        200,
      );
    },
  );

  app.openapi(pullEntries, async (c) => {
    return c.json(await pull(deps, authOf(c).userId, c.req.valid('query')), 200);
  });

  app.openapi(listCycleEntries, async (c) => {
    const { start } = c.req.valid('param');
    return c.json(await cycleEntries(deps, authOf(c).userId, start, c.req.valid('query')), 200);
  });
}
