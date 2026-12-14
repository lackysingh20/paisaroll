/**
 * Runs the on-device engine for the reveal (plan §6: no network). Only the public result leaves this
 * file: the internal score is dropped here and never stored or shown (CLAUDE.md product rule 1).
 */
import { assess, type AssessmentResult } from '@paisaroll/engine';

import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';

export type RevealOutcome =
  { kind: 'ok'; result: AssessmentResult } | { kind: 'incomplete' } | { kind: 'error' };

export function runAssessment(answers: QuizDraftAnswers | undefined): RevealOutcome {
  const engineAnswers = answers ? toEngineAnswers(answers) : null;
  if (!engineAnswers) return { kind: 'incomplete' };
  try {
    return { kind: 'ok', result: assess(engineAnswers).result };
  } catch {
    return { kind: 'error' };
  }
}

export interface Disclaimers {
  /** DIS-5 */
  provisional: boolean;
  /** DIS-6: a supported city whose reference amounts are still being checked. */
  city: string | null;
  /** DIS-7: age over the reference range, "Other city" or age not given. */
  outsideRange: boolean;
}

export function disclaimersFor(result: AssessmentResult, answers: QuizDraftAnswers): Disclaimers {
  const city = answers.city?.kind === 'city' ? answers.city.name : null;
  return {
    provisional: result.provisional,
    city: city && result.flags.includes('expense_benchmark_unavailable') ? city : null,
    outsideRange: result.flags.some((f) => f === 'age_unsupported' || f === 'city_unsupported'),
  };
}
