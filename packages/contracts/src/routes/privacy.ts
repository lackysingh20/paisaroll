import { createRoute, z } from '@hono/zod-openapi';
import { bearerAuth, errors, json, Timestamp, Uuid } from '../common';
import { OtpProof } from './account';

export const ExportRequest = z
  .object({
    id: Uuid,
    status: z.enum(['queued', 'processing', 'ready', 'expired']),
    requestedAt: Timestamp,
    readyBy: Timestamp.openapi({ description: 'Within 72 hours of the request.' }),
    downloadUrl: z
      .url()
      .nullable()
      .openapi({ description: 'Short-lived link, present when ready.' }),
    downloadExpiresAt: Timestamp.nullable(),
  })
  .openapi('ExportRequest');

export const requestExport = createRoute({
  method: 'post',
  path: '/privacy/export',
  operationId: 'requestExport',
  tags: ['privacy'],
  summary: 'Request a copy of my data (needs a fresh OTP)',
  security: bearerAuth,
  request: { body: { content: json(OtpProof), required: true } },
  responses: {
    202: { description: 'Queued.', content: json(ExportRequest) },
    ...errors(400, 401, 403, 409, 410, 423, 429),
  },
});

export const getExport = createRoute({
  method: 'get',
  path: '/privacy/export/{id}',
  operationId: 'getExport',
  tags: ['privacy'],
  summary: 'Status of a data export',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }) },
  responses: {
    200: { description: 'The export request.', content: json(ExportRequest) },
    ...errors(400, 401, 403, 404),
  },
});

export const DeletionRequest = z
  .object({
    id: Uuid,
    status: z.enum(['scheduled', 'cancelled', 'completed']),
    requestedAt: Timestamp,
    scheduledFor: Timestamp.openapi({
      description:
        'Deletion runs at 00:00 IST on day 30 after the request (retention.md §7.5, PROPOSED); the user can cancel until then.',
    }),
  })
  .openapi('DeletionRequest');

export const requestDeletion = createRoute({
  method: 'post',
  path: '/privacy/delete',
  operationId: 'requestDeletion',
  tags: ['privacy'],
  summary: 'Delete my account (needs a fresh OTP)',
  description: 'Also offered through a web link, as Google Play requires.',
  security: bearerAuth,
  request: { body: { content: json(OtpProof), required: true } },
  responses: {
    202: { description: 'Scheduled.', content: json(DeletionRequest) },
    ...errors(400, 401, 403, 410, 423, 429),
  },
});

export const cancelDeletion = createRoute({
  method: 'post',
  path: '/privacy/delete/cancel',
  operationId: 'cancelDeletion',
  tags: ['privacy'],
  summary: 'Cancel a scheduled account deletion',
  security: bearerAuth,
  responses: {
    200: { description: 'Cancelled.', content: json(DeletionRequest) },
    ...errors(401, 404),
  },
});
