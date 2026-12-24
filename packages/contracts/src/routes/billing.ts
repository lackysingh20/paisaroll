import { createRoute, z } from '@hono/zod-openapi';
import { bearerAuth, errors, json, Timestamp } from '../common';

export const Entitlements = z
  .object({
    plusEnabled: z.boolean().openapi({
      description:
        'Whether Plus is switched on (C5). While off, Plus features are free for everyone.',
    }),
    plus: z.object({
      active: z.boolean(),
      source: z.enum(['none', 'app_store', 'play_store', 'promo']),
      expiresAt: Timestamp.nullable(),
    }),
  })
  .openapi('Entitlements');

export const getEntitlements = createRoute({
  method: 'get',
  path: '/entitlements',
  operationId: 'getEntitlements',
  tags: ['billing'],
  summary: 'What this user is entitled to',
  security: bearerAuth,
  responses: {
    200: { description: 'Entitlements.', content: json(Entitlements) },
    ...errors(401, 403),
  },
});

export const revenuecatWebhook = createRoute({
  method: 'post',
  path: '/webhooks/revenuecat',
  operationId: 'revenuecatWebhook',
  tags: ['webhooks'],
  summary: 'RevenueCat subscription events (inert while Plus is off)',
  description:
    'Authenticated with a shared secret in the Authorization header. Idempotent by event id; ' +
    'the server re-fetches the subscriber after each event.',
  request: {
    headers: z.object({ authorization: z.string().max(500) }),
    body: {
      content: json(z.object({ event: z.object({ id: z.string().max(200) }).loose() }).loose()),
      required: true,
    },
  },
  responses: {
    200: { description: 'Received.', content: json(z.object({ received: z.literal(true) })) },
    ...errors(400, 401),
  },
});
