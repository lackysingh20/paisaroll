/**
 * P-Plan's data: the assessment (identity flags, provisional), this cycle's plan and Roll from
 * `/plan/current` (null before tracker setup), and the saved quiz answers for the Essentials
 * breakdown (best effort). `null` on the skip path (`quiz_not_taken`).
 */
import { ApiError, unwrap, type ApiClient, type components } from '@/core/api';

import { loadAssessment, type ApiAssessment } from './assessment';

export type MonthlyPlan = components['schemas']['MonthlyPlan'];
export type FinancialAnswers = components['schemas']['FinancialAnswers'];

export interface PlanData {
  assessment: ApiAssessment;
  plan: MonthlyPlan | null;
  answers: FinancialAnswers | null;
}

export async function loadPlan(api: ApiClient): Promise<PlanData | null> {
  const assessment = await loadAssessment(api);
  if (!assessment) return null;
  const [plan, answers] = await Promise.all([
    unwrap(api.GET('/plan/current')).catch((e: unknown) => {
      if (e instanceof ApiError && e.code === 'tracker_not_set_up') return null;
      throw e;
    }),
    unwrap(api.GET('/profile/financial')).then(
      (p) => p.answers,
      () => null,
    ),
  ]);
  return { assessment, plan, answers };
}
