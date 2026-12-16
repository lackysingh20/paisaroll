import { assess } from '@paisaroll/engine';

import { toEngineAnswers, type QuizDraftAnswers } from '@/features/quiz/model/answers';
import { PARITY } from '@/features/quiz/model/fixtures';

import { fromApi, type ApiAssessment } from './assessment';
import { toApiAssessment } from './testing/api-assessment';

const amount = (inr: number) => ({ kind: 'amount' as const, paise: inr * 100 });

/** Parity plus variants that reach other identities, steps and flags. */
const CASES: Record<string, QuizDraftAnswers> = {
  parity: PARITY,
  provisional: { ...PARITY, salary: { kind: 'unknown' }, selfHealth: 'unknown' },
  deficit: { ...PARITY, homeBills: amount(45_000), dailyNeeds: amount(12_000) },
  wellOff: {
    ...PARITY,
    salary: amount(200_000),
    emergencyFund: amount(1_500_000),
    monthlyInvestments: amount(40_000),
    term: 'yes',
  },
  otherCity: { ...PARITY, city: { kind: 'other' }, emis: amount(20_000) },
};

describe('fromApi: the inverse of the API’s assessment mapping', () => {
  it.each(Object.entries(CASES))(
    '%s: engine result → API body → back is unchanged',
    (_, answers) => {
      const engine = toEngineAnswers(answers);
      expect(engine).not.toBeNull();
      const result = assess(engine!).result;
      expect(fromApi(toApiAssessment(result))).toEqual(result);
    },
  );

  it('reads the contract’s field names (a hand-written API body)', () => {
    const body = toApiAssessment(assess(toEngineAnswers(PARITY)!).result);
    const literal: ApiAssessment = {
      ...body,
      plan: { ...body.plan, emergencyPaise: 750_000 },
      next: {
        next: 'strategist',
        kind: 'clear_caps',
        actions: [
          {
            cap: 'ef1',
            confirm: false,
            amountPaise: 5_000_000,
            monthlyPaise: 750_000,
            etaMonths: 7,
          },
        ],
        step: null,
        keepInvestingPaise: null,
      },
    };
    const r = fromApi(literal);
    expect(r.plan.emergency).toBe(750_000);
    expect(r.next.actions[0]).toEqual({
      cap: 'ef1',
      confirm: false,
      amount: 5_000_000,
      monthly: 750_000,
      etaMonths: 7,
    });
  });
});
