import { AppError } from '../../core/errors';
import type { ParserFailure } from './parser';

/** Statement codes from the contract's ErrorCode list (PRD §6.13; statement-parser.md errors). */
export const statementErrors = {
  consentRequired: () =>
    new AppError(400, 'consent_required', 'Please tick the box so we can read this statement.'),
  tooLarge: () =>
    new AppError(413, 'statement_too_large', 'This file is too big. Upload a PDF under 10 MB.'),
  /** The parser's own words are shown as they are (PRD §6.13). */
  parser: (code: ParserFailure, message: string) =>
    new AppError(code === 'too_large' ? 413 : 422, `statement_${code}`, message),
  // The contract has no code for this yet (contract-change request).
  parserUnavailable: () =>
    new AppError(
      503,
      'internal_error',
      "We can't read statements just now. Please try again in a few minutes.",
    ),
  alreadyApplied: () =>
    new AppError(409, 'statement_already_applied', 'You have already used this statement.'),
  notOffered: () =>
    new AppError(400, 'invalid_request', 'Some of these items are not from this statement.'),
  setupNeedsSalaryAndBalance: () =>
    new AppError(
      400,
      'invalid_request',
      'To set up your tracker, keep your salary on and add your balance today.',
    ),
};
