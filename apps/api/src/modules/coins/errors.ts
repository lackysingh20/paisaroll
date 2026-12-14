import { AppError } from '../../core/errors';

/** Coin and reward codes from the contract's ErrorCode list (PRD §9.5 rule 7, §9.4). */
export const coinErrors = {
  insufficientCoins: () =>
    new AppError(409, 'insufficient_coins', "You don't have enough coins for this yet."),
  maxFreezesHeld: () => new AppError(409, 'max_freezes_held', 'You already have 2 freezes.'),
  themeOwned: () => new AppError(409, 'theme_owned', 'You already have this theme.'),
  themeNotOwned: () => new AppError(409, 'theme_not_owned', 'Get this theme before you use it.'),
  idempotencyKeyReused: () =>
    new AppError(
      409,
      'idempotency_key_reused',
      'This request was already used for something else. Please try again.',
    ),
};
