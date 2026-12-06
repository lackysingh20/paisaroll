import { z } from '@hono/zod-openapi';

/** Money is integer paise in every contract (product rule 4). */
export const Paise = z.number().int().openapi({
  description: 'Money in integer paise (₹1 = 100 paise). Never a float.',
  example: 2350000,
});

export const PositivePaise = z
  .number()
  .int()
  .positive()
  .openapi({ description: 'Money in integer paise, above zero.', example: 24000 });

export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .openapi({ description: 'Calendar date in Asia/Kolkata (YYYY-MM-DD).', example: '2026-12-05' });

export const Timestamp = z.iso
  .datetime({ offset: true })
  .openapi({ description: 'ISO 8601 timestamp.', example: '2026-12-05T18:30:00+05:30' });

export const Uuid = z.uuid().openapi({ example: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f' });

export const IndianMobile = z
  .string()
  .regex(/^\+91[6-9]\d{9}$/)
  .openapi({
    description: 'Indian mobile number in E.164: +91 and 10 digits starting 6–9 (SH-BRD §4.2).',
    example: '+919876543210',
  });

export const Platform = z.enum(['android', 'ios']).openapi('Platform');

export const Category = z
  .enum([
    'food',
    'eating_out',
    'travel',
    'shopping',
    'bills',
    'rent',
    'family',
    'emis',
    'health',
    'fun',
    'other',
  ])
  .openapi('Category', {
    description:
      'Everyday spend category (D4; eating_out added by conflict-log 61). Default buckets live in data/categories/v1.',
  });

export const ErrorResponse = z
  .object({
    error: z.object({
      code: z
        .string()
        .openapi({ description: 'Stable machine-readable code.', example: 'otp_invalid' }),
      message: z.string().openapi({ description: 'Plain, kind, user-facing text.' }),
      requestId: z.string().optional(),
    }),
  })
  .openapi('ErrorResponse');

export const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } });

const STATUS_TEXT = {
  400: 'The request is invalid.',
  401: 'Not signed in, or the token is invalid or expired.',
  403: 'Signed in, but not allowed to do this.',
  404: 'Not found.',
  409: 'Conflicts with the current state.',
  410: 'Expired or no longer available.',
  413: 'Too large.',
  422: 'Understood, but it cannot be processed.',
  423: 'Locked for now. Try again later.',
  429: 'Too many requests. Try again later.',
  500: 'Something went wrong on our side.',
  503: 'Temporarily unavailable.',
} as const;

export type ErrorStatus = keyof typeof STATUS_TEXT;

interface ErrorResponseConfig {
  description: string;
  content: { 'application/json': { schema: typeof ErrorResponse } };
}

/** Standard error responses, spread into a route's `responses`. */
export function errors<const S extends readonly ErrorStatus[]>(
  ...statuses: S
): { [K in S[number]]: ErrorResponseConfig } {
  const out: Partial<Record<ErrorStatus, ErrorResponseConfig>> = {};
  for (const status of statuses) {
    out[status] = { description: STATUS_TEXT[status], content: json(ErrorResponse) };
  }
  return out as { [K in S[number]]: ErrorResponseConfig };
}

/** Security requirement for app routes: a 30-minute JWT access token. */
export const bearerAuth = [{ bearerAuth: [] }];

/** Security requirement for admin routes: Google IAP's signed header, verified server-side. */
export const iapAuth = [{ iap: [] }];
