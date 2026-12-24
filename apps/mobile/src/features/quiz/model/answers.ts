/**
 * Quiz answers as the screens hold them, and the mapping to the engine's `QuizAnswers`.
 *
 * Untouched questions are `undefined`: nothing is pre-filled (plan §5.2). "Not sure" is `unknown`,
 * never ₹0; "None" / "Nothing yet" is a real ₹0 (PRD §4.3 rule 4; CLAUDE.md product rule 2).
 * Amounts are integer paise (CLAUDE.md product rule 4).
 */
import {
  allocate,
  known,
  NOT_APPLICABLE,
  paise,
  UNKNOWN,
  type Answer,
  type Paise,
  type QuizAnswers,
} from '@paisaroll/engine';

import {
  AGE_MAX,
  AGE_MIN,
  EMERGENCY_MAX_INR,
  MONTHLY_MAX_INR,
  SALARY_MAX_INR,
  SALARY_MIN_INR,
  type City,
} from './config';

export type AmountAnswer =
  | { kind: 'amount'; paise: number }
  /** "None" or "Nothing yet": a confirmed ₹0. */
  | { kind: 'none' }
  /** "Not sure". */
  | { kind: 'unknown' };

export type AgeAnswer = { kind: 'years'; years: number } | { kind: 'unknown' };
export type CityAnswer = { kind: 'city'; name: City } | { kind: 'other' };
export type OwnCover = 'yes' | 'no' | 'unknown';
/** `na`: "No family to cover" / "No one depends on my income" (PRD §4.3 P-Quiz3). */
export type OtherCover = OwnCover | 'na';

export interface QuizDraftAnswers {
  age?: AgeAnswer;
  city?: CityAnswer;
  salary?: AmountAnswer;
  /** Optional. */
  extraIncome?: AmountAnswer;
  homeBills?: AmountAnswer;
  dailyNeeds?: AmountAnswer;
  family?: AmountAnswer;
  emis?: AmountAnswer;
  lifestyle?: AmountAnswer;
  selfHealth?: OwnCover;
  familyHealth?: OtherCover;
  term?: OtherCover;
  /** Optional. */
  premium?: AmountAnswer;
  emergencyFund?: AmountAnswer;
  monthlyInvestments?: AmountAnswer;
}

export type AmountField =
  | 'salary'
  | 'extraIncome'
  | 'homeBills'
  | 'dailyNeeds'
  | 'family'
  | 'emis'
  | 'lifestyle'
  | 'premium'
  | 'emergencyFund'
  | 'monthlyInvestments';

export const EXPENSE_FIELDS = ['homeBills', 'dailyNeeds', 'family', 'emis', 'lifestyle'] as const;

export type QuizStep = 1 | 2 | 3 | 4 | 5;

/** Fields that must be answered (a value, None or Not sure) before Next is enabled. */
const REQUIRED: Record<QuizStep, readonly (keyof QuizDraftAnswers)[]> = {
  1: ['age', 'city', 'salary'],
  2: EXPENSE_FIELDS,
  3: ['selfHealth', 'familyHealth', 'term'],
  4: ['emergencyFund'],
  5: ['monthlyInvestments'],
};

const STEP_AMOUNTS: Record<QuizStep, readonly AmountField[]> = {
  1: ['salary', 'extraIncome'],
  2: EXPENSE_FIELDS,
  3: ['premium'],
  4: ['emergencyFund'],
  5: ['monthlyInvestments'],
};

/** Every question on a step, optional ones too. */
export const STEP_ANSWERS: Record<QuizStep, readonly (keyof QuizDraftAnswers)[]> = {
  1: ['age', 'city', 'salary', 'extraIncome'],
  2: EXPENSE_FIELDS,
  3: ['selfHealth', 'familyHealth', 'term', 'premium'],
  4: ['emergencyFund'],
  5: ['monthlyInvestments'],
};

const rupeesToPaise = (r: number) => r * 100;

/** Accepted typed range per amount field, in paise (SH §10.1; PRD §4.3). */
export const AMOUNT_RANGE: Record<AmountField, { min: number; max: number }> = {
  salary: { min: rupeesToPaise(SALARY_MIN_INR), max: rupeesToPaise(SALARY_MAX_INR) },
  extraIncome: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  homeBills: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  dailyNeeds: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  family: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  emis: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  lifestyle: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  premium: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
  emergencyFund: { min: 0, max: rupeesToPaise(EMERGENCY_MAX_INR) },
  monthlyInvestments: { min: 0, max: rupeesToPaise(MONTHLY_MAX_INR) },
};

export type FieldError = 'salaryRange' | 'amountMax' | 'ageRange';

/** The error to show when the user leaves a field, or null. */
export function amountError(field: AmountField, a: AmountAnswer | undefined): FieldError | null {
  if (a?.kind !== 'amount') return null;
  const { min, max } = AMOUNT_RANGE[field];
  if (a.paise >= min && a.paise <= max) return null;
  return field === 'salary' ? 'salaryRange' : 'amountMax';
}

/**
 * Ages above the maximum are an input error. Ages under 18 are not: they block the quiz when the
 * user taps Next (PRD §4.13 AC6).
 */
export function ageError(a: AgeAnswer | undefined): FieldError | null {
  if (a?.kind !== 'years') return null;
  return a.years > AGE_MAX ? 'ageRange' : null;
}

export function isUnderAge(d: QuizDraftAnswers): boolean {
  return d.age?.kind === 'years' && d.age.years < AGE_MIN;
}

/** Every required question answered and every typed value in range. */
export function isStepComplete(step: QuizStep, d: QuizDraftAnswers): boolean {
  if (REQUIRED[step].some((k) => d[k] === undefined)) return false;
  if (STEP_AMOUNTS[step].some((f) => amountError(f, d[f]) !== null)) return false;
  return step !== 1 || ageError(d.age) === null;
}

/** The first step that isn't complete, or null when the quiz is done. */
export function firstIncompleteStep(d: QuizDraftAnswers): QuizStep | null {
  for (const s of [1, 2, 3, 4, 5] as const) if (!isStepComplete(s, d)) return s;
  return null;
}

/** Known value or ₹0 for "None"; null for "Not sure" or untouched. */
export function knownPaise(a: AmountAnswer | undefined): Paise | null {
  if (a?.kind === 'amount') return paise(a.paise);
  if (a?.kind === 'none') return paise(0);
  return null;
}

/**
 * P-Quiz2's live line (PRD §4.3): the known spends so far and what's left of a known salary.
 * Unknown and untouched spends are left out, never counted as ₹0.
 */
export function spendSummary(d: QuizDraftAnswers): { spent: Paise; salary: Paise | null } {
  const spent = EXPENSE_FIELDS.reduce((sum, f) => sum + (knownPaise(d[f]) ?? 0), 0);
  return { spent: paise(spent), salary: knownPaise(d.salary) };
}

/** P-Quiz4's target line: the engine's full emergency fund target for a known salary (PR-BRD §03). */
export function emergencyTarget(d: QuizDraftAnswers): Paise | null {
  const salary = knownPaise(d.salary);
  if (salary === null || salary <= 0) return null;
  return allocate({
    salary,
    mandatory: paise(0),
    emergencyOpening: paise(0),
    rollOpening: paise(0),
  }).emergencyTarget;
}

function amountAnswer(a: AmountAnswer | undefined, optional: boolean): Answer<Paise> {
  if (a === undefined) return optional ? NOT_APPLICABLE : UNKNOWN;
  if (a.kind === 'unknown') return UNKNOWN;
  return known(a.kind === 'none' ? paise(0) : paise(a.paise));
}

function cover(c: OtherCover | undefined): Answer<boolean> {
  if (c === 'yes') return known(true);
  if (c === 'no') return known(false);
  if (c === 'na') return NOT_APPLICABLE;
  return UNKNOWN;
}

/**
 * The engine's input. Optional questions left blank count as ₹0 ("nothing to add"), the way the site
 * reads them; "Not sure" on them stays unknown. Returns null until every step is complete.
 */
export function toEngineAnswers(d: QuizDraftAnswers): QuizAnswers | null {
  if (firstIncompleteStep(d) !== null) return null;
  return {
    age: d.age?.kind === 'years' ? known(d.age.years) : UNKNOWN,
    // "Other city" has no salary reference; the engine flags it and the result is provisional.
    city: d.city?.kind === 'city' ? known(d.city.name) : known('other'),
    salary: amountAnswer(d.salary, false),
    extraIncome: amountAnswer(d.extraIncome, true),
    expenses: {
      homeBills: amountAnswer(d.homeBills, false),
      dailyNeeds: amountAnswer(d.dailyNeeds, false),
      family: amountAnswer(d.family, false),
      emis: amountAnswer(d.emis, false),
      lifestyle: amountAnswer(d.lifestyle, false),
    },
    insurance: {
      selfHealth: cover(d.selfHealth),
      familyHealth: cover(d.familyHealth),
      term: cover(d.term),
      // engine-spec §4.1 rule 2 (Site levelquiz.js premiumOf): a premium counts only when some
      // cover is Yes; otherwise it is nothing to add, never an unknown.
      premium: [d.selfHealth, d.familyHealth, d.term].includes('yes')
        ? amountAnswer(d.premium, true)
        : NOT_APPLICABLE,
    },
    emergencyFund: amountAnswer(d.emergencyFund, false),
    monthlyInvestments: amountAnswer(d.monthlyInvestments, false),
  };
}

function fromAmount(a: Answer<Paise>, optional: boolean): AmountAnswer | undefined {
  if (a.status === 'unknown') return { kind: 'unknown' };
  // An optional question left blank was saved as not_applicable; it stays blank when edited.
  if (a.status === 'not_applicable') return optional ? undefined : { kind: 'none' };
  return a.value === 0 ? { kind: 'none' } : { kind: 'amount', paise: a.value };
}

function fromCover(a: Answer<boolean>): OtherCover {
  if (a.status === 'known') return a.value ? 'yes' : 'no';
  return a.status === 'unknown' ? 'unknown' : 'na';
}

/**
 * Saved answers back into the quiz's screen shape, so P-PlanInputs opens each step pre-filled
 * (PRD §4.7). The inverse of `toEngineAnswers`: a round trip gives the same saved answers.
 */
export function fromEngineAnswers(a: QuizAnswers): QuizDraftAnswers {
  const city = a.city.status === 'known' ? a.city.value : 'other';
  return {
    age: a.age.status === 'known' ? { kind: 'years', years: a.age.value } : { kind: 'unknown' },
    city: city === 'other' ? { kind: 'other' } : { kind: 'city', name: city as City },
    salary: fromAmount(a.salary, false),
    extraIncome: fromAmount(a.extraIncome, true),
    homeBills: fromAmount(a.expenses.homeBills, false),
    dailyNeeds: fromAmount(a.expenses.dailyNeeds, false),
    family: fromAmount(a.expenses.family, false),
    emis: fromAmount(a.expenses.emis, false),
    lifestyle: fromAmount(a.expenses.lifestyle, false),
    selfHealth: fromCover(a.insurance.selfHealth) as OwnCover,
    familyHealth: fromCover(a.insurance.familyHealth),
    term: fromCover(a.insurance.term),
    premium: fromAmount(a.insurance.premium, true),
    emergencyFund: fromAmount(a.emergencyFund, false),
    monthlyInvestments: fromAmount(a.monthlyInvestments, false),
  };
}
