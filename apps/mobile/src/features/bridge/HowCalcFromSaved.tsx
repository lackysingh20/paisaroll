/**
 * P-HowCalc from P-Plan and P-Level (screens.md P-HowCalc entries): the reveal's sheet on the saved
 * assessment. The saved answers give DIS-6's city; until they load, or if they can't, the sheet shows
 * without that line. Mounted only while open.
 */
import { unwrap, type components } from '@/core/api';
import type { Disclaimers } from '@/features/reveal/model/result';
import { HowCalcSheet } from '@/features/reveal/ui/HowCalcSheet';
import { useRemote } from '@/features/spends/data/remote';

import type { ApiAssessment } from './assessment';

/** The saved answers' city is all DIS-6 needs. */
type SavedAnswers = Pick<components['schemas']['FinancialAnswers'], 'city'> | null;

export function savedDisclaimers(a: ApiAssessment, answers: SavedAnswers): Disclaimers {
  const city = answers?.city.status === 'known' ? answers.city.value : null;
  return {
    provisional: a.provisional,
    city: city && a.flags.includes('expense_benchmark_unavailable') ? city : null,
    outsideRange: a.flags.some((f) => f === 'age_unsupported' || f === 'city_unsupported'),
  };
}

export function HowCalcFromSaved({
  assessment,
  answers,
  onClose,
}: {
  assessment: ApiAssessment;
  /** P-Plan has them already; otherwise they are fetched. */
  answers?: SavedAnswers;
  onClose: () => void;
}) {
  const fetched = useRemote<SavedAnswers>('howcalc:answers', (api) =>
    answers !== undefined
      ? Promise.resolve(answers)
      : unwrap(api.GET('/profile/financial')).then(
          (p) => p.answers,
          () => null,
        ),
  ).state;
  const saved = answers !== undefined ? answers : fetched.kind === 'ready' ? fetched.data : null;
  return (
    <HowCalcSheet visible onClose={onClose} disclaimers={savedDisclaimers(assessment, saved)} />
  );
}
