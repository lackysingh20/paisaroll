/**
 * P-PlanInputs' working copy (PRD §4.7): the saved answers in the quiz's screen shape, the profile
 * version they came from (a stale version gets 409), and the assessment before the edit (for "Here's
 * what changed"). Shared by `/plan/inputs` and `/plan/inputs/[step]`; held in memory only and
 * dropped when the list closes, so leaving without Save changes nothing (PROPOSED).
 */
import { useSyncExternalStore } from 'react';

import type { QuizDraftAnswers, QuizStep } from '@/features/quiz/model/answers';

import type { ApiAssessment } from './assessment';

export interface PlanEdit {
  version: number;
  saved: QuizDraftAnswers;
  answers: QuizDraftAnswers;
  before: ApiAssessment;
}

let current: PlanEdit | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const planEdit = {
  get: () => current,
  start(edit: Omit<PlanEdit, 'answers'>) {
    current = { ...edit, answers: edit.saved };
    emit();
  },
  setAnswers(answers: QuizDraftAnswers) {
    if (!current) return;
    current = { ...current, answers };
    emit();
  },
  clear() {
    current = null;
    emit();
  },
};

export function usePlanEdit(): PlanEdit | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

export function resetPlanEditForTests() {
  current = null;
}

/** The questions each quiz step holds (PRD §4.3), for the list's summaries and Add chips. */
export const STEP_FIELDS: Record<QuizStep, readonly (keyof QuizDraftAnswers)[]> = {
  1: ['age', 'city', 'salary', 'extraIncome'],
  2: ['homeBills', 'dailyNeeds', 'family', 'emis', 'lifestyle'],
  3: ['selfHealth', 'familyHealth', 'term', 'premium'],
  4: ['emergencyFund'],
  5: ['monthlyInvestments'],
};

/** A step with any "Not sure" answer shows the Add chip (PRD §4.7). */
export function hasNotSure(step: QuizStep, d: QuizDraftAnswers): boolean {
  return STEP_FIELDS[step].some((k) => {
    const v = d[k];
    return v === 'unknown' || (typeof v === 'object' && v.kind === 'unknown');
  });
}

/** Whether any answer differs from the saved ones (Save is disabled until something changes). */
export function isChanged(e: PlanEdit): boolean {
  return JSON.stringify(e.answers) !== JSON.stringify(e.saved);
}

const isUnknown = (v: unknown) =>
  v === 'unknown' || (typeof v === 'object' && v !== null && 'kind' in v && v.kind === 'unknown');

/** events.md §4.2 `plan_inputs_saved`: which answers changed, never what they are. */
export function whatChanged({ saved, answers }: PlanEdit) {
  const changed = Object.values(STEP_FIELDS)
    .flat()
    .filter((k) => JSON.stringify(answers[k]) !== JSON.stringify(saved[k]));
  return {
    fields_changed: changed.map((k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)),
    unknowns_resolved: changed.filter((k) => isUnknown(saved[k]) && !isUnknown(answers[k])).length,
  };
}
