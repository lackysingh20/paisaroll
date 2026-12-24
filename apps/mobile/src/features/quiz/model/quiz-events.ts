/**
 * What the quiz says to analytics about a signed-in member who allowed it (events.md §4.2): bands
 * and codes, never an age, an amount or a typed city (§3 rules 2–4).
 */
import { ageBand } from '@paisaroll/engine';

import { knownPaise, STEP_ANSWERS, type QuizDraftAnswers, type QuizStep } from './answers';

/** events.md §3.1 `duration_band`. */
export function durationBand(ms: number): string {
  const s = ms / 1000;
  if (s < 30) return 'lt_30';
  if (s < 60) return '30_59';
  if (s < 120) return '60_119';
  if (s < 300) return '120_299';
  return '300_plus';
}

/** events.md §3.1 `salary_band`. */
function salaryBand(d: QuizDraftAnswers): string {
  const salary = knownPaise(d.salary);
  if (salary === null) return 'unknown';
  const rupees = salary / 100;
  if (rupees < 25_000) return 'lt_25k';
  if (rupees < 50_000) return '25k_50k';
  if (rupees < 1_00_000) return '50k_1l';
  if (rupees < 2_00_000) return '1l_2l';
  return '2l_plus';
}

/** events.md §3 rule 3: the workbook's band. */
function ageCode(d: QuizDraftAnswers): string {
  if (d.age?.kind !== 'years') return 'unknown';
  const band = ageBand(d.age.years);
  return band ? `${band.ageMin}_${band.ageMax}` : '60_plus';
}

const cityCode = (d: QuizDraftAnswers) =>
  d.city?.kind === 'city' ? d.city.name.toLowerCase().replaceAll(' ', '_') : 'other';

export function unknownCount(d: QuizDraftAnswers, steps: readonly QuizStep[]): number {
  return steps
    .flatMap((s) => STEP_ANSWERS[s])
    .filter((k) => {
      const v = d[k];
      return v === 'unknown' || (typeof v === 'object' && v.kind === 'unknown');
    }).length;
}

/** `quiz_step_completed`. `input_methods` isn't sent: the inputs don't say how they were used. */
export function stepCompleted(step: QuizStep, d: QuizDraftAnswers, ms: number) {
  return {
    step,
    unknown_count: unknownCount(d, [step]),
    duration_band: durationBand(ms),
    ...(step === 1 && {
      age_band: ageCode(d),
      city: cityCode(d),
      salary_band: salaryBand(d),
      extra_income_given: (knownPaise(d.extraIncome) ?? 0) > 0,
    }),
    ...(step === 3 && {
      self_health: d.selfHealth,
      family_health: d.familyHealth,
      term: d.term,
      premium_given: (knownPaise(d.premium) ?? 0) > 0,
    }),
  };
}
