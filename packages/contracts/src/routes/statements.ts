import { createRoute, z } from '@hono/zod-openapi';
import {
  bearerAuth,
  Category,
  Cursor,
  errors,
  IsoDate,
  json,
  MAX_AMOUNT_PAISE,
  PageQuery,
  Paise,
  Timestamp,
  Uuid,
} from '../common';
import { Locale } from './account';

/**
 * Bank statement upload → pattern → apply (prd-v1.md §6.13–6.15; statement-parser.md). The PDF is
 * read once in memory and never stored. Only the pattern summary and what the user applies are
 * kept. Each upload carries its own statement_processing consent (consents.md §4.5).
 */

const Bank = z.enum(['HDFC', 'SBI', 'ICICI', 'AXIS', 'KOTAK', 'OTHER']).openapi('Bank');

export const StatementUpload = z
  .object({
    file: z
      .instanceof(Blob)
      .openapi({ type: 'string', format: 'binary', description: 'PDF, at most 10 MB.' }),
    password: z.string().max(64).optional().openapi({ description: 'Never stored or logged.' }),
    consentDocumentVersion: z.string().min(1).max(20).openapi({
      description:
        'The statement tick, required on every upload. The grant is stored and linked to this statement.',
    }),
    locale: Locale.default('en'),
  })
  .openapi('StatementUpload');

const FoundBill = z.object({
  key: z.string().max(200),
  name: z.string().max(200),
  amountPaise: Paise.max(MAX_AMOUNT_PAISE),
  dayOfMonth: z.number().int().min(1).max(31),
  category: Category,
});

export const StatementPreview = z
  .object({
    statementId: Uuid,
    bank: Bank,
    period: z.object({ from: IsoDate, to: IsoDate }),
    monthsCovered: z.number().int().min(3).max(6),
    warnings: z.array(z.enum(['trimmed_to_6_months', 'balance_mismatch', 'rows_skipped'])),
    pattern: z.object({
      averageMonthlySpendPaise: Paise,
      monthlyTotals: z.array(
        z.object({
          month: z.string().regex(/^\d{4}-\d{2}$/),
          spentPaise: Paise,
          partial: z.boolean(),
        }),
      ),
      topCategories: z
        .array(
          z.object({
            category: Category,
            amountPaise: Paise,
            percent: z.number().int().min(0).max(100),
          }),
        )
        .max(4),
      usualByCategory: z.array(z.object({ category: Category, amountPaise: Paise })).openapi({
        description:
          'Monthly average per category, rounded up to ₹500: a pattern, not a budget (Q6, Proposed).',
      }),
    }),
    found: z.object({
      salary: z
        .object({ amountPaise: Paise, dayOfMonth: z.number().int().min(1).max(31) })
        .nullable(),
      bills: z.array(FoundBill),
      closingBalance: z.object({ amountPaise: Paise, on: IsoDate }).nullable(),
    }),
    thisCycleDebits: z
      .array(
        z.object({
          date: IsoDate,
          amountPaise: Paise,
          category: Category.nullable(),
          description: z.string().openapi({ description: 'Masked by the parser.' }),
          likelyDuplicate: z
            .boolean()
            .openapi({ description: '"Looks like you already added this".' }),
        }),
      )
      .openapi({
        description: 'For the optional "Also add this cycle\'s spends" row (Proposed). Not stored.',
      }),
  })
  .openapi('StatementPreview');

export const uploadStatement = createRoute({
  method: 'post',
  path: '/statements',
  operationId: 'uploadStatement',
  tags: ['statements'],
  summary: 'Upload a bank statement PDF and see the pattern',
  description:
    'At most 5 parse attempts an IST day, wrong-password and failed ones included; uploads refused before parsing ' +
    '(no tick, over 10 MB, not a PDF) do not count (owner, 2026-12-12). Parser failures return 422 with statement_* ' +
    'codes; 413 statement_too_large; 400 consent_required without the tick; 503 statement_parser_unavailable ' +
    'when the parser is down or answers outside its contract.',
  security: bearerAuth,
  request: {
    body: { content: { 'multipart/form-data': { schema: StatementUpload } }, required: true },
  },
  responses: {
    200: { description: 'Parsed.', content: json(StatementPreview) },
    ...errors(400, 401, 403, 413, 422, 429, 503),
  },
});

export const ApplyStatementRequest = z
  .object({
    salary: z
      .object({
        amountPaise: Paise.min(100_000).max(100_000_000),
        dayOfMonth: z.number().int().min(1).max(31),
      })
      .optional()
      .openapi({ description: 'A different amount from the saved salary is a salary change.' }),
    bills: z.array(FoundBill).max(30),
    balancePaise: Paise.min(0).max(500_000_000).optional(),
    spends: z
      .array(
        z.object({
          date: IsoDate,
          amountPaise: Paise.min(100).max(100_000_000),
          category: Category,
          note: z.string().max(40).optional(),
        }),
      )
      .max(300),
  })
  .openapi('ApplyStatementRequest', {
    description: 'Only the ticked rows. The plan is not changed.',
  });

export const applyStatement = createRoute({
  method: 'post',
  path: '/statements/{id}/apply',
  operationId: 'applyStatement',
  tags: ['statements'],
  summary: 'Use what the statement found',
  description:
    'Once per statement: 409 statement_already_applied. New entries reach the phone through GET /entries.',
  security: bearerAuth,
  request: {
    params: z.object({ id: Uuid }),
    body: { content: json(ApplyStatementRequest), required: true },
  },
  responses: {
    200: {
      description: 'Applied.',
      content: json(
        z.object({
          salary: z.boolean(),
          bills: z.number().int().min(0),
          balance: z.boolean(),
          spends: z.number().int().min(0),
        }),
      ),
    },
    ...errors(400, 401, 403, 404, 409),
  },
});

export const StatementRecord = z
  .object({
    id: Uuid,
    bank: Bank.nullable(),
    uploadedAt: Timestamp,
    period: z.object({ from: IsoDate, to: IsoDate }).nullable(),
    status: z.enum(['parsed', 'applied', 'failed', 'data_deleted']),
  })
  .openapi('StatementRecord');

export const listStatements = createRoute({
  method: 'get',
  path: '/statements',
  operationId: 'listStatements',
  tags: ['statements'],
  summary: 'Statements I shared',
  security: bearerAuth,
  request: { query: PageQuery },
  responses: {
    200: {
      description: 'Statements.',
      content: json(
        z.object({ statements: z.array(StatementRecord), nextCursor: Cursor.nullable() }),
      ),
    },
    ...errors(400, 401, 403),
  },
});

export const deleteStatementData = createRoute({
  method: 'delete',
  path: '/statements/{id}/data',
  operationId: 'deleteStatementData',
  tags: ['statements'],
  summary: 'Delete the bills and spends a statement created',
  description: 'The audit row (bank, months, count) stays until account deletion (consents.md §7).',
  security: bearerAuth,
  request: { params: z.object({ id: Uuid }) },
  responses: {
    204: { description: 'Deleted.' },
    ...errors(400, 401, 403, 404),
  },
});
