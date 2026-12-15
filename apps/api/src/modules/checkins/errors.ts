import { AppError } from '../../core/errors';

/** Check-in codes from the contract's ErrorCode list (PRD §9.6). */
export const checkinErrors = {
  alreadyCompleted: () =>
    new AppError(409, 'checkin_already_completed', 'You finished this check-in already.'),
};
