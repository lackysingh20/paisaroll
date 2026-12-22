/** Small rules for P-MonthlyRead (PRD §8.9). The server works out every figure. */
import { paise, type AssessmentResult } from '@paisaroll/engine';

import type { components } from '@/core/api';

import { addDaysIso, daysBetweenIso } from './insights';

export type MonthlyRead = components['schemas']['MonthlyRead'];
export type ReadCard = MonthlyRead['cards'][number];

const KINDS: readonly string[] = [
  'headline',
  'numbers',
  'report_card',
  'money_type',
  'next_month',
] satisfies ReadCard['kind'][];

/** Cards this version can draw, each only with data: a locked money type has none. */
export function shownCards(read: MonthlyRead): ReadCard[] {
  return read.cards.filter(
    (c) => KINDS.includes(c.kind) && !(c.kind === 'money_type' && c.moneyType.status === 'locked'),
  );
}

/**
 * Journeys J7 "not enough data for a full read". PROPOSED: the API sends no spend count, so a closed
 * month with no money type (which needs 10 spends) is the short one.
 */
export function isShortRead(read: MonthlyRead): boolean {
  return !read.soFar && !shownCards(read).some((c) => c.kind === 'money_type');
}

/** `cycle_age_days`: whole days since salary day closed the cycle; 0 while it is open. */
export function cycleAgeDays(read: MonthlyRead, today: string): number {
  return Math.max(0, daysBetweenIso(addDaysIso(read.cycle.end, 1), today));
}

/** The contract's milestone in the engine's shape, for the reveal's `milestoneLines`. */
export function milestoneOf(n: components['schemas']['NextMilestone']): AssessmentResult['next'] {
  const p = (v: number | null) => (v === null ? null : paise(v));
  return {
    next: n.next,
    kind: n.kind,
    actions: n.actions.map((a) => ({
      cap: a.cap,
      confirm: a.confirm,
      amount: p(a.amountPaise),
      monthly: p(a.monthlyPaise),
      etaMonths: a.etaMonths,
    })),
    step: n.step,
    keepInvesting: p(n.keepInvestingPaise),
  };
}
