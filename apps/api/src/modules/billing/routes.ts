import { getEntitlements, revenuecatWebhook } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { authOf } from '../../core/auth';
import { secretsMatch } from '../../core/crypto';
import type { AppDeps } from '../../core/deps';
import { errors } from '../../core/errors';
import type { Router } from '../../core/router';
import { liveConfig } from '../config/config-service';

const { entitlements, webhookEvents } = schema;

async function plusEnabled(deps: AppDeps) {
  // No live config means Plus is off: every feature stays free (prd-v1.md §2.3).
  return (await liveConfig(deps.db))?.flags.plusEnabled === true;
}

export function registerBillingRoutes(app: Router, deps: AppDeps) {
  app.openapi(getEntitlements, async (c) => {
    const { userId } = authOf(c);
    const [row] = await deps.db
      .select()
      .from(entitlements)
      .where(eq(entitlements.userId, userId))
      .limit(1);
    return c.json(
      {
        plusEnabled: await plusEnabled(deps),
        plus: {
          active: row?.plusActive ?? false,
          source: row?.source ?? 'none',
          expiresAt: row?.expiresAt?.toISOString() ?? null,
        },
      },
      200,
    );
  });

  /**
   * RevenueCat sends the Authorization value configured in its dashboard. Until the secret exists
   * (D14) every call is refused. Each event id is recorded once; while Plus is off, or until the
   * subscriber adapter exists (Q4), events are recorded and left unprocessed (`processed_at` null)
   * so they can be replayed.
   */
  app.openapi(revenuecatWebhook, async (c) => {
    const secret = deps.config.revenuecatWebhookSecret;
    const { authorization } = c.req.valid('header');
    if (!secret || !secretsMatch(authorization, secret)) throw errors.unauthorized();
    const { event } = c.req.valid('json');
    const inserted = await deps.db
      .insert(webhookEvents)
      .values({ provider: 'revenuecat', eventId: event.id, receivedAt: deps.clock.now() })
      .onConflictDoNothing()
      .returning({ eventId: webhookEvents.eventId });
    const duplicate = inserted.length === 0;
    deps.logger.info(
      {
        code: duplicate ? 'revenuecat_event_duplicate' : 'revenuecat_event_recorded',
        plus_enabled: await plusEnabled(deps),
      },
      'RevenueCat event received; not processed while Plus is off',
    );
    return c.json({ received: true as const }, 200);
  });
}
