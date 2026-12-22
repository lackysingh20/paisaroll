/**
 * What a next step's button does (interaction-pass LV1, PROPOSED table). Investing never gets one:
 * no step leads to a product (product rule 6). "I have cover now" only updates the user's own answer.
 */
import type { Step } from '@paisaroll/engine';
import type { Href } from 'expo-router';

import { splitGoals, type Goal } from '@/features/goals/model/goals';
import type { RemoteState } from '@/features/spends/data/remote';

export interface StepAction {
  label: 'startFund' | 'addMoney' | 'addAnswer' | 'haveCover';
  href: Href;
}

/** The quiz step that asks about each thing a "Confirm…" step names. */
const QUESTION: Partial<Record<Step['key'], 3 | 4 | 5>> = {
  health: 3,
  term: 3,
  emergency: 4,
  investments: 5,
};

export function stepAction(
  step: Pick<Step, 'key' | 'confirm'>,
  goals: RemoteState<Goal[]>,
): StepAction | null {
  const question = QUESTION[step.key];
  if (step.confirm)
    return {
      label: 'addAnswer',
      href: question ? `/plan/inputs?step=${question}` : '/plan/inputs',
    };
  if (step.key === 'health' || step.key === 'term')
    return { label: 'haveCover', href: '/plan/inputs?step=3' };
  if (step.key !== 'emergency' || goals.kind === 'loading') return null;
  const fund = goals.kind === 'ready' ? splitGoals(goals.data).emergency : null;
  // Goals that couldn't load: P-GoalEdit handles a fund that already exists.
  if (!fund) return { label: 'startFund', href: '/goals/new?suggested=emergency' };
  return fund.status === 'active' ? { label: 'addMoney', href: `/goals/${fund.id}/deposit` } : null;
}

/** DIS-3 shows with the steps about investing. */
export const isInvesting = (step: Step) => step.key === 'investments' || step.key === 'grow';
