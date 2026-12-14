import { AppError } from '../../core/errors';

/** Assessment codes from the contract's ErrorCode list (core/errors.ts has none of them yet). */
export const assessmentErrors = {
  quizNotTaken: () =>
    new AppError(404, 'quiz_not_taken', 'Find your money level first to see this.'),
  under18: () => new AppError(422, 'under_18', 'PaisaRoll is for people 18 and over.'),
  /** A save based on a `baseVersion` that is no longer the live one (the shared stale-save code). */
  versionConflict: () =>
    new AppError(
      409,
      'version_conflict',
      'Your answers were changed somewhere else. Please check them and save again.',
    ),
};
