/** Quiz answers. Unknown is never zero (CLAUDE.md product rule 2). */
import type { Paise } from '../money';

export type Answer<T> =
  | { readonly status: 'known'; readonly value: T }
  | { readonly status: 'unknown' }
  | { readonly status: 'not_applicable' };

export const known = <T>(value: T): Answer<T> => ({ status: 'known', value });
export const UNKNOWN: Answer<never> = { status: 'unknown' };
export const NOT_APPLICABLE: Answer<never> = { status: 'not_applicable' };

/**
 * The five onboarding screens (PR-BRD "Inputs"). "Not sure" on every question (D1) is `UNKNOWN`.
 * For an amount, `NOT_APPLICABLE` means "doesn't apply to me" and counts as a confirmed ₹0 (no loan → no
 * EMI). For insurance it removes that score weight (PR-BRD §06); own health cover always applies.
 */
export interface QuizAnswers {
  age: Answer<number>;
  city: Answer<string>;
  salary: Answer<Paise>;
  /** Shown separately; V1 targets use salary only (PR-BRD §02). */
  extraIncome: Answer<Paise>;
  expenses: {
    homeBills: Answer<Paise>;
    dailyNeeds: Answer<Paise>;
    family: Answer<Paise>;
    emis: Answer<Paise>;
    lifestyle: Answer<Paise>;
  };
  insurance: {
    selfHealth: Answer<boolean>;
    familyHealth: Answer<boolean>;
    term: Answer<boolean>;
    /** Monthly premiums; part of mandatory spend (PR-BRD §03 "M"). */
    premium: Answer<Paise>;
  };
  emergencyFund: Answer<Paise>;
  monthlyInvestments: Answer<Paise>;
}

export type Tri = 'yes' | 'no' | 'na' | 'unknown';

export function tri(a: Answer<boolean>): Tri {
  if (a.status === 'known') return a.value ? 'yes' : 'no';
  return a.status === 'not_applicable' ? 'na' : 'unknown';
}

/** Known value; ₹0 when not applicable; null when unknown. */
export function amount(a: Answer<Paise>): Paise | null {
  if (a.status === 'known') return a.value;
  return a.status === 'not_applicable' ? (0 as Paise) : null;
}
