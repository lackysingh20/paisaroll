import { AppError } from '../../core/errors';

/** Bill codes from the contract's ErrorCode list (PRD §6.16). */
export const billErrors = {
  alreadySettled: () =>
    new AppError(409, 'bill_already_settled', 'This bill is already marked for this month.'),
  cycleClosed: () => new AppError(409, 'cycle_closed', 'Pick a date in this cycle.'),
};
