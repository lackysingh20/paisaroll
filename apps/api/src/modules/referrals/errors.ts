import { AppError } from '../../core/errors';

/** Referral codes from the contract's ErrorCode list. */
export const referralErrors = {
  /** PROPOSED interim: the contract has no `referral_not_pending` yet (WS10's CC-1 F). */
  notPending: () =>
    new AppError(409, 'version_conflict', 'This referral was already decided. Reload to see it.'),
};
