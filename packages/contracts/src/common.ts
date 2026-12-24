import { z } from '@hono/zod-openapi';

/** Money is integer paise in every contract (product rule 4). */
export const Paise = z.number().int().openapi({
  description: 'Money in integer paise (₹1 = 100 paise). Never a float.',
  example: 2350000,
});

/**
 * The most money one request field can carry: ₹10 crore, the highest amount the app's own forms take
 * (the emergency fund, EMERGENCY_MAX_INR). Fields with a product range keep their own, lower maximum.
 */
export const MAX_AMOUNT_PAISE = 10_000_000_000;

/** The largest value of a Postgres `integer` column. Above it a query fails, so it is refused first. */
export const MAX_DB_INT = 2_147_483_647;

/** The longest email address (RFC 5321 §4.5.3.1.3, with the erratum). */
export const EMAIL_MAX = 254;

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

export const Bucket = z
  .enum(['home_bills', 'daily_needs', 'family', 'loans_emis', 'lifestyle'])
  .openapi('Bucket', { description: 'Plan bucket (plan §2.3; categories.md §3).' });

/** Coins are a count, never money: no cash value (product rule 7). */
export const Coins = z
  .number()
  .int()
  .openapi({ description: 'A number of coins. Coins have no cash value.', example: 50 });

export const Cursor = z
  .string()
  .min(1)
  .max(200)
  .openapi({ description: 'Opaque cursor from the previous page. Never parse it.' });

/**
 * Header for online-only writes that move coins or money between goals: one UUID per user action,
 * reused on every retry (offline-sync.md §4). A replay returns the stored outcome.
 */
export const IdempotencyHeaders = z.object({
  // Lower-case: Hono validates headers by their lower-cased names. HTTP header names ignore case.
  'idempotency-key': Uuid.openapi({ description: 'One UUID per user action, reused on retries.' }),
});

/**
 * Every error code the APIs return on purpose. The app switches on `code`, never on `message`.
 * Adding a code is a contract change.
 */
export const ErrorCode = z
  .enum([
    // general
    'invalid_request',
    'not_found',
    'rate_limited',
    'internal_error',
    'config_unavailable',
    'idempotency_key_reused',
    // auth and sessions
    'unauthorized',
    'token_expired',
    'session_revoked',
    'refresh_invalid',
    'refresh_reused',
    'device_mismatch',
    // OTP
    'otp_invalid',
    'otp_expired',
    'otp_locked',
    'otp_rate_limited',
    'otp_resend_too_soon',
    'otp_send_failed',
    'whatsapp_not_available',
    // account and consent
    'phone_mismatch',
    'same_phone',
    'phone_in_use',
    'consents_required',
    'consent_required',
    'consent_version_outdated',
    'consent_not_changeable',
    'age_confirmation_required',
    'under_18',
    // account deletion wait (conflict log 76): a signed-in deletion_scheduled session may only read /me, cancel or log out
    'deletion_scheduled',
    // assessment and tracker
    'quiz_not_taken',
    'tracker_not_set_up',
    'cycle_closed',
    // sync
    'cursor_expired',
    'batch_too_large',
    // goals and bills
    'goal_limit_reached',
    'emergency_goal_exists',
    'goal_not_active',
    'withdrawal_exceeds_saved',
    'bill_already_settled',
    // statements (the parser's codes, prefixed)
    'statement_not_pdf',
    'statement_unreadable',
    'statement_password_required',
    'statement_password_incorrect',
    'statement_too_large',
    'statement_too_short',
    'statement_no_transactions',
    'statement_unsupported_layout',
    'statement_already_applied',
    // the statement parser is down or answered outside its contract (503; WS-6)
    'statement_parser_unavailable',
    // coins and rewards
    'insufficient_coins',
    'max_freezes_held',
    'theme_owned',
    'theme_not_owned',
    'checkin_already_completed',
    // admin console (WS-10 CC-1 F): a staff member without access (unknown, inactive or a role too low)
    'forbidden',
    // a save based on a version that is no longer live (409): admin config and content (WS-10 CC-1 F), the financial profile (WS-6)
    'version_conflict',
    // admin console (WS-10 CC-1 F): a referral no longer held for review (409, A-07); a staff email already
    // listed (409, A-11); a change that would leave no active admin (409, A-11)
    'referral_not_pending',
    'staff_exists',
    'last_admin',
    // admin console (conflict log 88): only an export past its due time and not ready yet can be retried (409, A-05)
    'privacy_request_not_retryable',
  ])
  .openapi('ErrorCode', { description: 'Stable machine-readable error code.' });

export const ErrorResponse = z
  .object({
    error: z.object({
      code: z.union([ErrorCode, z.string()]).openapi({
        description:
          'One of ErrorCode. Clients treat a code they do not know as a general failure: older app builds meet newer codes.',
      }),
      message: z.string().openapi({ description: 'Plain, kind, user-facing text.' }),
      requestId: z.string().optional(),
      retryAfterSeconds: z.number().int().positive().optional().openapi({
        description:
          'With 423 and 429 (and some 503s): seconds until a retry can work. Same as the Retry-After header.',
      }),
      attemptsLeft: z.number().int().nonnegative().optional().openapi({
        description: 'With otp_invalid: wrong codes left before the number is locked.',
      }),
      reason: z.string().optional().openapi({
        description:
          'With session_revoked: why the session ended. `signed_in_elsewhere` (the account was opened on another phone) or `refresh_reused` (a refresh token was used twice). Absent for other revocations; clients treat an unknown value as absent.',
      }),
    }),
  })
  .openapi('ErrorResponse');

export const json = <T extends z.ZodType>(schema: T) => ({ 'application/json': { schema } });

/** A cycle runs from one salary day to the day before the next (SH §10.7). */
export const CycleQuery = z.object({
  cycle: IsoDate.optional().openapi({
    param: { name: 'cycle', in: 'query' },
    description: 'Start date of the cycle. Omit for the current cycle.',
  }),
});

export const PageQuery = z.object({
  cursor: Cursor.optional().openapi({ param: { name: 'cursor', in: 'query' } }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .openapi({ param: { name: 'limit', in: 'query' } }),
});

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

/**
 * Security requirement for app routes: a 30-minute JWT access token. Every such route also declares
 * 403: an account waiting for deletion gets `403 deletion_scheduled` everywhere except `GET /me`,
 * `POST /privacy/delete/cancel` and `POST /auth/logout` (test/routes.test.ts).
 */
export const bearerAuth = [{ bearerAuth: [] }];

/** Security requirement for admin routes: Google IAP's signed header, verified server-side. */
export const iapAuth = [{ iap: [] }];
