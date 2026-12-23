import { assess, resolveCity, rupees, UNKNOWN } from '@paisaroll/engine';

import {
  ageError,
  amountError,
  emergencyTarget,
  firstIncompleteStep,
  fromEngineAnswers,
  isStepComplete,
  isUnderAge,
  spendSummary,
  toEngineAnswers,
  type QuizDraftAnswers,
} from './answers';
import { CITIES } from './config';
import { PARITY } from './fixtures';

const amount = (inr: number) => ({ kind: 'amount' as const, paise: inr * 100 });
const NONE = { kind: 'none' as const };
const NOT_SURE = { kind: 'unknown' as const };

describe('steps and validation', () => {
  it('a fresh quiz has nothing answered and starts at step 1', () => {
    expect(firstIncompleteStep({})).toBe(1);
    expect(isStepComplete(1, {})).toBe(false);
  });

  it('step 1 needs age, city and salary; additional income is optional', () => {
    const d: QuizDraftAnswers = { age: { kind: 'unknown' }, city: { kind: 'other' } };
    expect(isStepComplete(1, d)).toBe(false);
    expect(isStepComplete(1, { ...d, salary: NOT_SURE })).toBe(true);
  });

  it('"Not sure" and "None" both count as answers', () => {
    const d: QuizDraftAnswers = {
      homeBills: NOT_SURE,
      dailyNeeds: NONE,
      family: amount(0),
      emis: NONE,
      lifestyle: NOT_SURE,
    };
    expect(isStepComplete(2, d)).toBe(true);
    expect(isStepComplete(2, { ...d, lifestyle: undefined })).toBe(false);
  });

  it('step 3 needs the three cover answers; the premium is optional', () => {
    expect(isStepComplete(3, { selfHealth: 'yes', familyHealth: 'na' })).toBe(false);
    expect(isStepComplete(3, { selfHealth: 'yes', familyHealth: 'na', term: 'unknown' })).toBe(
      true,
    );
  });

  it('salary must be ₹1,000–₹10,00,000 and blocks Next while out of range', () => {
    expect(amountError('salary', amount(999))).toBe('salaryRange');
    expect(amountError('salary', amount(10_00_001))).toBe('salaryRange');
    expect(amountError('salary', amount(1_000))).toBeNull();
    expect(amountError('salary', NOT_SURE)).toBeNull();
    expect(isStepComplete(1, { ...PARITY, salary: amount(500) })).toBe(false);
  });

  it('monthly amounts stop at ₹10,00,000', () => {
    expect(amountError('lifestyle', amount(10_00_001))).toBe('amountMax');
    expect(amountError('lifestyle', amount(10_00_000))).toBeNull();
  });

  it('an age over the maximum is an input error; under 18 is a block, not an error', () => {
    expect(ageError({ kind: 'years', years: 101 })).toBe('ageRange');
    expect(ageError({ kind: 'years', years: 17 })).toBeNull();
    expect(isUnderAge({ age: { kind: 'years', years: 17 } })).toBe(true);
    expect(isUnderAge({ age: { kind: 'years', years: 18 } })).toBe(false);
    expect(isUnderAge({ age: { kind: 'unknown' } })).toBe(false);
  });
});

describe('P-Quiz2 live line and P-Quiz4 target', () => {
  it('adds only known spends; Not sure is left out, never ₹0', () => {
    const s = spendSummary({ ...PARITY, family: NOT_SURE });
    expect(s.spent).toBe(rupees(15_000 + 6_000 + 5_000));
    expect(s.salary).toBe(rupees(50_000));
  });

  it('has no salary when salary is Not sure', () => {
    expect(spendSummary({ salary: NOT_SURE }).salary).toBeNull();
  });

  it('the emergency fund target is the engine’s six months of salary', () => {
    expect(emergencyTarget({ salary: amount(50_000) })).toBe(rupees(3_00_000));
    expect(emergencyTarget({ salary: NOT_SURE })).toBeNull();
  });
});

describe('mapping to the engine', () => {
  it('returns nothing until every step is complete', () => {
    expect(toEngineAnswers({ ...PARITY, monthlyInvestments: undefined })).toBeNull();
  });

  it('plan §11 parity: The Grinder, the five plan lines and a ₹50,000 / 7-month milestone', () => {
    const answers = toEngineAnswers(PARITY);
    expect(answers).not.toBeNull();
    const { result } = assess(answers!);
    expect(result.identity).toBe('grinder');
    expect(result.provisional).toBe(false);
    const p = result.plan;
    expect([p.essentials, p.emergency, p.lifestyle, p.roll, p.investment]).toEqual(
      [23_500, 7_500, 5_000, 2_500, 11_500].map(rupees),
    );
    expect(result.next.next).toBe('strategist');
    expect(result.next.actions[0]).toMatchObject({ amount: rupees(50_000), etaMonths: 7 });
  });

  it('"Not sure" stays unknown and makes the result provisional (never ₹0)', () => {
    const answers = toEngineAnswers({ ...PARITY, emergencyFund: NOT_SURE })!;
    expect(answers.emergencyFund).toEqual(UNKNOWN);
    const { result } = assess(answers);
    expect(result.provisional).toBe(true);
    expect(result.steps.some((s) => s.key === 'emergency' && s.confirm)).toBe(true);
  });

  it('a blank optional premium or extra income counts as nothing to add, not unknown', () => {
    const answers = toEngineAnswers(PARITY)!;
    expect(answers.insurance.premium.status).toBe('not_applicable');
    expect(answers.extraIncome.status).toBe('not_applicable');
    expect(toEngineAnswers({ ...PARITY, premium: NOT_SURE })!.insurance.premium).toEqual(UNKNOWN);
  });

  it('engine-spec §4.1 rule 2: the premium counts only when some cover is Yes (site premiumOf)', () => {
    const noCover = { selfHealth: 'no', familyHealth: 'unknown', term: 'na' } as const;
    // Not sure on the premium with no cover is not an unknown: nothing is provisional.
    const unsure = toEngineAnswers({ ...PARITY, ...noCover, premium: NOT_SURE })!;
    expect(unsure.insurance.premium.status).toBe('not_applicable');
    // A typed premium with no cover is left out of Essentials.
    const typed = assess(toEngineAnswers({ ...PARITY, ...noCover, premium: amount(2_000) })!);
    const blank = assess(toEngineAnswers({ ...PARITY, ...noCover, premium: undefined })!);
    expect(typed.result.plan.essentials).toBe(blank.result.plan.essentials);
    expect(typed.result.flags).not.toContain('premium_unknown');
    // With any cover Yes it counts.
    const withTerm = toEngineAnswers({
      ...PARITY,
      ...noCover,
      term: 'yes',
      premium: amount(2_000),
    })!;
    expect(withTerm.insurance.premium).toEqual({ status: 'known', value: rupees(2_000) });
  });

  it('maps cover answers, including "No family to cover" as not applicable', () => {
    const a = toEngineAnswers({ ...PARITY, selfHealth: 'no', familyHealth: 'unknown' })!;
    expect(a.insurance.selfHealth).toEqual({ status: 'known', value: false });
    expect(a.insurance.familyHealth).toEqual(UNKNOWN);
    expect(a.insurance.term.status).toBe('not_applicable');
  });

  it('"Other city" and "Prefer not to say" make the result provisional', () => {
    const other = assess(toEngineAnswers({ ...PARITY, city: { kind: 'other' } })!).result;
    expect(other.provisional).toBe(true);
    expect(other.flags).toContain('city_unsupported');
    const noAge = assess(toEngineAnswers({ ...PARITY, age: { kind: 'unknown' } })!).result;
    expect(noAge.provisional).toBe(true);
  });

  it('every city chip is a workbook city the engine recognises', () => {
    for (const c of CITIES) expect(resolveCity(c)).toBe(c);
  });
});

describe('fromEngineAnswers (P-PlanInputs pre-fill, PRD §4.7)', () => {
  it('round-trips the parity answers', () => {
    const saved = toEngineAnswers(PARITY)!;
    expect(toEngineAnswers(fromEngineAnswers(saved))).toEqual(saved);
  });

  it('keeps Not sure, None, Other city and blank optional questions as they were', () => {
    const d: QuizDraftAnswers = {
      ...PARITY,
      age: NOT_SURE,
      city: { kind: 'other' },
      salary: NOT_SURE,
      extraIncome: undefined,
      family: NOT_SURE,
      selfHealth: 'unknown',
      familyHealth: 'no',
      term: 'yes',
      premium: amount(1_200),
      emergencyFund: NONE,
    };
    const back = fromEngineAnswers(toEngineAnswers(d)!);
    expect(back).toEqual({ ...d, extraIncome: undefined });
    expect(back.family).toEqual(NOT_SURE);
    expect(back.emergencyFund).toEqual(NONE);
    expect(back.extraIncome).toBeUndefined();
  });
});
