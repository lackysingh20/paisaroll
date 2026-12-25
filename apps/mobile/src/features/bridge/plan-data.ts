/**
 * P-Plan's data: the assessment (identity flags, provisional), this cycle's plan and Roll from
 * `/plan/current` (null before tracker setup), and the saved quiz answers for the Essentials
 * breakdown (best effort). `null` on the skip path (`quiz_not_taken`).
 */
import { useCallback, useMemo } from 'react';

import { ApiError, unwrap, type ApiClient, type components } from '@/core/api';

import { useOutbox } from '@/core/outbox';
import { useRemote, type RemoteCache } from '@/features/spends/data/remote';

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

/** The `plan` snapshot: `{}` once an answer or the setup has changed and the plan was not read again. */
interface PlanCopy {
  data?: PlanData | null;
}

/** P-Plan's data, with the last copy kept in the encrypted database for offline (screens.md, O). */
export function usePlan() {
  const outbox = useOutbox();
  const cache = useMemo<RemoteCache<PlanData | null> | undefined>(
    () =>
      outbox
        ? {
            read: () => outbox.snapshot<PlanCopy>('plan')?.value.data,
            save: (data) => outbox.saveSnapshot('plan', { data } satisfies PlanCopy),
          }
        : undefined,
    [outbox],
  );
  return useRemote('plan:current', loadPlan, cache);
}

/** After a save that changes the plan: the copy is out of date, and offline P-Plan would show it. */
export function useForgetPlanCopy(): () => void {
  const outbox = useOutbox();
  return useCallback(() => outbox?.saveSnapshot('plan', {} satisfies PlanCopy), [outbox]);
}
