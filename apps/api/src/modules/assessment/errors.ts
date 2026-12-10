import { AppError } from '../../core/errors';

/** Assessment codes from the contract's ErrorCode list (core/errors.ts has none of them yet). */
export const assessmentErrors = {
  quizNotTaken: () =>
    new AppError(404, 'quiz_not_taken', 'Find your money level first to see this.'),
  under18: () => new AppError(422, 'under_18', 'PaisaRoll is for people 18 and over.'),
  /**
   * The contract says a stale `baseVersion` gets 409 but names no code. Requested as a
   * contract change (docs/plans/status/WS-6.md, Requests); clients treat unknown codes as general.
   */
  profileVersionConflict: () =>
    new AppError(
      409,
      'profile_version_conflict',
      'Your answers were changed somewhere else. Please check them and save again.',
    ),
};
