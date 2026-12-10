import { AppError } from '../../core/errors';

/** Sync codes from the contract's ErrorCode list (core/errors.ts has none of them yet). */
export const entryErrors = {
  deviceMismatch: () =>
    new AppError(
      403,
      'device_mismatch',
      "This phone isn't the one you're signed in on. Please sign in again.",
    ),
  batchTooLarge: () =>
    new AppError(413, 'batch_too_large', 'Too many changes in one go. Please send fewer.'),
  cursorExpired: () =>
    new AppError(410, 'cursor_expired', 'Your entries need a full refresh on this phone.'),
};
