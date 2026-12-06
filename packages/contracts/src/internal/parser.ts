import { z } from '@hono/zod-openapi';
import { Category } from '../common';

/**
 * Mirror of the statement parser's response (apps/statement-parser/app/schemas.py, POST /v1/parse).
 * The parser is internal: only the API calls it. Its FastAPI OpenAPI is the reference; this mirror
 * lets the API validate what comes back. Field names stay snake_case, as the parser sends them.
 */

const ParserPaise = z.number().int();

export const ParserTransaction = z.object({
  date: z.iso.date(),
  description_masked: z.string(),
  amount_paise: ParserPaise.nonnegative(),
  direction: z.enum(['debit', 'credit']),
  balance_paise: ParserPaise.nullable(),
  category: Category.nullable(),
  kind: z.enum(['spend', 'savings', 'card_payment', 'cash', 'self_transfer']).nullable(),
  is_salary: z.boolean(),
  bill_key: z.string().nullable(),
});

export const ParserSalary = z.object({
  amount_paise: ParserPaise,
  day_of_month: z.number().int().min(1).max(31),
});

export const ParserBill = z.object({
  key: z.string(),
  name: z.string(),
  amount_paise: ParserPaise,
  day_of_month: z.number().int().min(1).max(31),
  category: Category,
});

export const ParserPattern = z.object({
  average_monthly_debit_paise: ParserPaise,
  monthly_totals: z.array(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      debit_paise: ParserPaise,
      partial: z.boolean(),
    }),
  ),
  average_by_category: z.array(z.object({ category: Category, amount_paise: ParserPaise })),
  top_categories: z
    .array(
      z.object({
        category: Category,
        amount_paise: ParserPaise,
        percent: z.number().int().min(0).max(100),
      }),
    )
    .max(4),
});

export const ParseResult = z.object({
  bank: z.enum(['HDFC', 'SBI', 'ICICI', 'AXIS', 'KOTAK', 'OTHER']),
  period: z.object({ from: z.iso.date(), to: z.iso.date() }),
  months_covered: z.number().int().min(3).max(6),
  transactions: z.array(ParserTransaction),
  salary: ParserSalary.nullable(),
  bills: z.array(ParserBill),
  pattern: ParserPattern,
  closing_balance_paise: ParserPaise.nullable(),
  warnings: z.array(z.enum(['trimmed_to_6_months', 'balance_mismatch', 'rows_skipped'])),
});

export type ParseResult = z.infer<typeof ParseResult>;

/** Error codes the parser returns, by HTTP status. */
export const ParserErrorCode = z.enum([
  'not_pdf',
  'unreadable',
  'invalid_request',
  'password_required',
  'password_incorrect',
  'too_large',
  'too_short',
  'no_transactions',
  'unsupported_layout',
  'internal_error',
]);

export const ParserErrorBody = z.object({ code: ParserErrorCode, message: z.string() });

export type ParserErrorBody = z.infer<typeof ParserErrorBody>;
