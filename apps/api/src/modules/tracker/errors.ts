import { AppError } from '../../core/errors';

/** Tracker codes from the contract's ErrorCode list (core/errors.ts has none of them yet). */
export const trackerErrors = {
  notSetUp: () => new AppError(404, 'tracker_not_set_up', 'Set up your money to start tracking.'),
  salaryRequired: () =>
    new AppError(400, 'invalid_request', 'Please add your monthly salary to set up tracking.'),
  balanceRequired: () =>
    new AppError(400, 'invalid_request', 'Please add the money in your bank today.'),
  balanceNotHere: () =>
    new AppError(400, 'invalid_request', 'Update your balance from the balance screen.'),
};
