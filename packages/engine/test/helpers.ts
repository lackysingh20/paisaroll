/** Test helpers: build QuizAnswers from a compact, site-like description (amounts in rupees). */
import { NOT_APPLICABLE, UNKNOWN, known, type Answer, type QuizAnswers } from '../src/assessment';
import { rupees, type Paise } from '../src/money';

export type Ins = 'yes' | 'no' | 'unknown' | 'na';

export interface SimpleQuiz {
  age: number | null;
  city: string | null;
  salary: number | null;
  extra: number;
  home: number | null;
  daily: number | null;
  family: number | null;
  emi: number | null;
  life: number | null;
  self: Ins;
  fam: Ins;
  term: Ins;
  premium: number | null;
  ef: number | null;
  inv: number | null;
}

/** paisaroll.com defaults for a 25-year-old on ₹50,000 (levelquiz.js prefill), all insured "na"/"yes". */
export const BASE: SimpleQuiz = {
  age: 25,
  city: 'Mumbai',
  salary: 50_000,
  extra: 0,
  home: 15_000,
  daily: 6_000,
  family: 2_500,
  emi: 0,
  life: 5_000,
  self: 'yes',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 0,
  inv: 0,
};

const amt = (n: number | null): Answer<Paise> => (n === null ? UNKNOWN : known(rupees(n)));
const ins = (x: Ins): Answer<boolean> =>
  x === 'yes' ? known(true) : x === 'no' ? known(false) : x === 'na' ? NOT_APPLICABLE : UNKNOWN;

export function answers(q: Partial<SimpleQuiz> = {}): QuizAnswers {
  const x = { ...BASE, ...q };
  return {
    age: x.age === null ? UNKNOWN : known(x.age),
    city: x.city === null ? UNKNOWN : known(x.city),
    salary: amt(x.salary),
    extraIncome: known(rupees(x.extra)),
    expenses: {
      homeBills: amt(x.home),
      dailyNeeds: amt(x.daily),
      family: amt(x.family),
      emis: amt(x.emi),
      lifestyle: amt(x.life),
    },
    insurance: {
      selfHealth: ins(x.self),
      familyHealth: ins(x.fam),
      term: ins(x.term),
      premium: amt(x.premium),
    },
    emergencyFund: amt(x.ef),
    monthlyInvestments: amt(x.inv),
  };
}
