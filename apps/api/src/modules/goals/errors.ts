import { AppError } from '../../core/errors';

/** Goal codes from the contract's ErrorCode list (PRD §7). */
export const goalErrors = {
  limitReached: () =>
    new AppError(
      409,
      'goal_limit_reached',
      'You can have 5 goals at a time. Finish or delete one to add another.',
    ),
  emergencyExists: () =>
    new AppError(409, 'emergency_goal_exists', 'You already have an emergency fund.'),
  notActive: () =>
    new AppError(409, 'goal_not_active', "This goal is finished, so it can't change."),
  withdrawalExceedsSaved: () =>
    new AppError(422, 'withdrawal_exceeds_saved', "You can take out up to what's saved."),
  outsideCycle: () => new AppError(409, 'cycle_closed', 'Pick a date in this cycle.'),
};
