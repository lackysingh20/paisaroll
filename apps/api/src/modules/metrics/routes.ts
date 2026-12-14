import { countFunnelStep } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { DAY_MS, istDate } from '../../core/clock';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import { METRICS_POLICY } from '../../core/policy';
import { enforceLimit } from '../../core/rate-limit';
import type { Router } from '../../core/router';

const { funnelCounters } = schema;

/**
 * POST /metrics/funnel: anonymous pre-sign-up step counts (events.md §3 rule 5; consents.md §10
 * option A, Proposed). A step name and an IST date only. The IP is used, hashed, for the rate
 * limit and never stored with a counter; no user, device or install id reaches this route.
 */
export function registerMetricsRoutes(app: Router, deps: AppDeps) {
  app.openapi(countFunnelStep, async (c) => {
    const { step, day } = c.req.valid('json');
    const ip = c.get('clientIp');
    if (ip) {
      await enforceLimit(
        deps.db,
        deps.clock,
        `funnel:ip:${deps.keyHash(ip)}`,
        METRICS_POLICY.funnelPerIp,
      );
    }
    const now = deps.clock.now();
    const allowed = Array.from({ length: METRICS_POLICY.funnelDaysBack + 1 }, (_, back) =>
      istDate(new Date(now.getTime() - back * DAY_MS)),
    );
    if (!allowed.includes(day)) throw errors.invalidRequest();
    await deps.db
      .insert(funnelCounters)
      .values({ day, step, count: 1 })
      .onConflictDoUpdate({
        target: [funnelCounters.day, funnelCounters.step],
        set: { count: sql`${funnelCounters.count} + 1` },
      });
    return c.body(null, 204);
  });
}
