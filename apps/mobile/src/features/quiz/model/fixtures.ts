/** Shared test inputs for the quiz and the reveal. */
import type { QuizDraftAnswers } from './answers';

const amount = (inr: number) => ({ kind: 'amount' as const, paise: inr * 100 });
const NONE = { kind: 'none' as const };

/** Master plan §11: age 25, Mumbai, ₹50,000, ₹23,500 essentials, insured, no dependants, ₹0 EF and investing. */
export const PARITY: QuizDraftAnswers = {
  age: { kind: 'years', years: 25 },
  city: { kind: 'city', name: 'Mumbai' },
  salary: amount(50_000),
  homeBills: amount(15_000),
  dailyNeeds: amount(6_000),
  family: amount(2_500),
  emis: NONE,
  lifestyle: amount(5_000),
  selfHealth: 'yes',
  familyHealth: 'na',
  term: 'na',
  emergencyFund: NONE,
  monthlyInvestments: NONE,
};
