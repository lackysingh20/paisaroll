import { createRoute, z } from '@hono/zod-openapi';
import { errors, json } from '../common';

export const HealthResponse = z.object({ status: z.literal('ok') }).openapi('HealthResponse');

export const getHealth = createRoute({
  method: 'get',
  path: '/health',
  operationId: 'getHealth',
  tags: ['platform'],
  summary: 'Liveness check',
  description:
    'Every service answers GET /health. Never /healthz: Cloud Run reserves some paths ending in "z".',
  responses: {
    200: { description: 'The service is up.', content: json(HealthResponse) },
  },
});

export const AppConfig = z
  .object({
    configVersion: z
      .number()
      .int()
      .openapi({ description: 'Increases with every published change.' }),
    flags: z
      .object({
        plusEnabled: z.boolean().openapi({
          description: 'Plus subscriptions (C5). Off at launch; Plus features are free meanwhile.',
        }),
        partnerProductsEnabled: z
          .boolean()
          .openapi({ description: 'Phase 2 partner products (C6). Always off in V1.' }),
      })
      .catchall(z.boolean()),
    minSupportedAppVersion: z.object({ android: z.string(), ios: z.string() }),
    values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).openapi({
      description: 'Other remote values such as copy keys and timings. Never secrets.',
    }),
  })
  .openapi('AppConfig');

export const getConfig = createRoute({
  method: 'get',
  path: '/config',
  operationId: 'getConfig',
  tags: ['platform'],
  summary: 'Remote config and feature flags',
  description: 'Public and cacheable, so the app can read it before sign-in.',
  responses: {
    200: { description: 'The current config.', content: json(AppConfig) },
    ...errors(503),
  },
});
