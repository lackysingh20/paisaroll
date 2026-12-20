import { AppError } from '../../core/errors';

/** Referral codes from the contract's ErrorCode list. */
export const referralErrors = {
  /** A-07: the referral is no longer held for review (WS-10 request R-6). */
  notPending: () =>
    new AppError(
      409,
      'referral_not_pending',
      'This referral was already decided. Reload to see it.',
    ),
};
