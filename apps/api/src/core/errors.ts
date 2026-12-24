import type { ErrorCode, ErrorStatus } from '@paisaroll/contracts';
import type { z } from 'zod';

export type ErrorCodeName = z.infer<typeof ErrorCode>;

/** Optional fields of the contract's ErrorResponse (api.md §4). */
export interface ErrorExtras {
  /** With 423, 429 and some 503s; also sent as the Retry-After header. */
  retryAfterSeconds?: number;
  /** With otp_invalid: wrong codes left before the number is locked. */
  attemptsLeft?: number;
  /** With session_revoked: why the session ended (auth-sessions §10). */
  reason?: string;
}

/**
 * Every failure the api returns on purpose. The error handler maps it to the contracts'
 * ErrorResponse: a stable `code` from the contract's ErrorCode list and a plain, kind `message`
 * the app can show (product rule 5).
 */
export class AppError extends Error {
  override name = 'AppError';
  readonly status: ErrorStatus;
  readonly code: ErrorCodeName;
  readonly extras: ErrorExtras;
  readonly headers: Record<string, string>;

  constructor(status: ErrorStatus, code: ErrorCodeName, message: string, extras: ErrorExtras = {}) {
    super(message);
    this.status = status;
    this.code = code;
    const retryAfterSeconds =
      extras.retryAfterSeconds === undefined
        ? undefined
        : Math.max(1, Math.ceil(extras.retryAfterSeconds));
    this.extras = {
      ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      ...(extras.attemptsLeft === undefined ? {} : { attemptsLeft: extras.attemptsLeft }),
      ...(extras.reason === undefined ? {} : { reason: extras.reason }),
    };
    this.headers =
      retryAfterSeconds === undefined ? {} : { 'Retry-After': String(retryAfterSeconds) };
  }
}

const retryAfter = (seconds: number): ErrorExtras => ({ retryAfterSeconds: seconds });

/** Session revoke reasons sent with `session_revoked` (auth-sessions §5, §6). */
const SENT_REVOKE_REASONS = new Set(['signed_in_elsewhere', 'refresh_reused']);

/** Wait in whole minutes, rounded up, for messages ("Try again in 4 minutes."). */
function minutes(seconds: number): string {
  const m = Math.max(1, Math.ceil(seconds / 60));
  return m === 1 ? '1 minute' : `${m} minutes`;
}

export const errors = {
  invalidRequest: () =>
    new AppError(400, 'invalid_request', 'Some details are missing or not valid.'),
  unauthorized: () => new AppError(401, 'unauthorized', 'Please sign in to continue.'),
  tokenExpired: () => new AppError(401, 'token_expired', 'Your session has timed out.'),
  /** `revokedReason` is the session row's; only the reasons the app words are sent on. */
  sessionRevoked: (revokedReason?: string | null) =>
    new AppError(
      401,
      'session_revoked',
      'You have been signed out. Please sign in again.',
      revokedReason && SENT_REVOKE_REASONS.has(revokedReason) ? { reason: revokedReason } : {},
    ),
  refreshInvalid: () =>
    new AppError(401, 'refresh_invalid', 'Your session has ended. Please sign in again.'),
  refreshReused: () =>
    new AppError(401, 'refresh_reused', 'For your safety, please sign in again.'),
  notFound: () => new AppError(404, 'not_found', 'Not found.'),

  otpInvalid: (attemptsLeft: number) =>
    new AppError(
      400,
      'otp_invalid',
      `That code didn't match. ${attemptsLeft === 1 ? '1 try' : `${attemptsLeft} tries`} left.`,
      { attemptsLeft },
    ),
  otpExpired: () => new AppError(410, 'otp_expired', 'That code has expired. Get a new one.'),
  otpLocked: (seconds: number) =>
    new AppError(
      423,
      'otp_locked',
      `Too many tries. Try again in ${minutes(seconds)}.`,
      retryAfter(seconds),
    ),
  // PRD §5.2 send limits (conflict-log 107 K2): the 10-minute window, then the IST day.
  otpRateLimited: (seconds: number) =>
    new AppError(
      429,
      'otp_rate_limited',
      `You've asked for a few codes already. Try again in ${minutes(seconds)}.`,
      retryAfter(seconds),
    ),
  otpDailyLimit: (seconds: number) =>
    new AppError(
      429,
      'otp_rate_limited',
      'Try again tomorrow, or contact support.',
      retryAfter(seconds),
    ),
  otpResendTooSoon: (seconds: number) =>
    new AppError(
      429,
      'otp_resend_too_soon',
      'Please wait a few seconds before asking for a new code.',
      retryAfter(seconds),
    ),
  whatsappNotYet: () =>
    new AppError(
      400,
      'whatsapp_not_available',
      'WhatsApp is offered after the second resend. Please use SMS for now.',
    ),
  otpSendFailed: () =>
    new AppError(503, 'otp_send_failed', "We couldn't send the code. Please try again."),
  rateLimited: (seconds: number) =>
    new AppError(
      429,
      'rate_limited',
      'Too many requests. Please try again in a little while.',
      retryAfter(seconds),
    ),
  phoneMismatch: () =>
    new AppError(400, 'phone_mismatch', 'Please use the mobile number on your account.'),
  samePhone: () =>
    new AppError(400, 'same_phone', 'This is already the mobile number on your account.'),
  phoneInUse: () =>
    new AppError(409, 'phone_in_use', 'This mobile number is linked to another account.'),
  consentsRequired: () =>
    new AppError(
      400,
      'consents_required',
      'Please agree to the Terms and Privacy Policy and to account updates to continue.',
    ),
  ageConfirmationRequired: () =>
    new AppError(
      400,
      'age_confirmation_required',
      "Please confirm that you're 18 or older to continue.",
    ),
  consentVersionOutdated: (status: 400 | 409) =>
    new AppError(
      status,
      'consent_version_outdated',
      'This notice has been updated. Please review the latest version.',
    ),
  consentNotChangeable: (message: string) => new AppError(409, 'consent_not_changeable', message),
  deletionScheduled: () =>
    new AppError(
      403,
      'deletion_scheduled',
      'Your account is waiting to be deleted. Keep your account to carry on.',
    ),
  configUnavailable: () =>
    new AppError(503, 'config_unavailable', 'Something is being updated. Please try again soon.'),
  internal: () =>
    new AppError(500, 'internal_error', 'Something went wrong on our side. Please try again.'),
  /** 503, so the app's outbox waits and never counts it against an entry (offline-sync.md §11). */
  databaseUnavailable: () =>
    new AppError(503, 'internal_error', 'Something went wrong on our side. Please try again.'),
};
