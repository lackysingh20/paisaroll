import { rupees } from '@paisaroll/engine';

import {
  LOAN_TYPES,
  amountBand,
  amountSteps,
  calculate,
  initialInputs,
  rateBand,
  rateSteps,
  tenureChoices,
} from './calculator';

describe('EMI calculator model (PRD §11)', () => {
  it('starts each loan type on the SH §9 defaults', () => {
    expect(initialInputs('home')).toEqual({
      loanType: 'home',
      amountPaise: rupees(30_00_000),
      rateBps: 850,
      months: 240,
    });
    expect(initialInputs('personal')).toMatchObject({
      amountPaise: rupees(20_000),
      rateBps: 2_400,
      months: 6,
    });
    expect(initialInputs('card')).toMatchObject({
      amountPaise: rupees(50_000),
      rateBps: 1_500,
      months: 12,
    });
    expect(LOAN_TYPES).toEqual(['home', 'personal', 'card']);
  });

  it('offers tenure chips: home 5–30 years in 5s, personal and card 3–24 months (owner, 2026-12-15)', () => {
    expect(tenureChoices('home')).toEqual([60, 120, 180, 240, 300, 360]);
    expect(tenureChoices('personal')).toEqual([3, 6, 9, 12, 18, 24]);
    expect(tenureChoices('card')).toEqual([3, 6, 9, 12, 18, 24]);
  });

  it('gives the SH §9 check value: ₹20,000 at 24% for 6 months', () => {
    expect(calculate(initialInputs('personal'))).toEqual({
      emi: rupees(3_571),
      totalInterest: rupees(1_426),
      totalPayable: rupees(21_426),
    });
  });

  it('gives no result for an amount or rate outside the loan type’s range', () => {
    const personal = initialInputs('personal');
    expect(calculate({ ...personal, amountPaise: rupees(4_999) })).toBeNull();
    expect(calculate({ ...personal, amountPaise: rupees(5_00_001) })).toBeNull();
    expect(calculate({ ...personal, rateBps: 1_199 })).toBeNull();
    expect(calculate({ ...personal, rateBps: 3_601 })).toBeNull();
    expect(calculate({ ...personal, amountPaise: rupees(5_000) })).not.toBeNull();
  });

  it('moves the sliders in fixed steps: amounts in 100 steps, interest in 0.1%', () => {
    const home = amountSteps('home');
    expect(home[0]).toBe(rupees(1_00_000));
    expect(home[1]).toBe(rupees(2_00_000));
    expect(home.at(-1)).toBe(rupees(1_00_00_000));
    const card = amountSteps('card');
    expect(card[0]).toBe(rupees(5_000));
    expect(card[1]).toBe(rupees(10_000));
    expect(card.at(-1)).toBe(rupees(5_00_000));
    const rates = rateSteps('home');
    expect(rates[0]).toBe(600);
    expect(rates[1]).toBe(610);
    expect(rates.at(-1)).toBe(1_500);
  });

  it('sends money only as a band (events.md §3)', () => {
    expect(amountBand(rupees(99))).toBe('lt_100');
    expect(amountBand(rupees(1_250))).toBe('1k_4k');
    expect(amountBand(rupees(20_000))).toBe('10k_24k');
    expect(amountBand(rupees(99_999))).toBe('50k_99k');
    expect(amountBand(rupees(30_00_000))).toBe('1l_plus');
    expect(rateBand(850)).toBe('lt_10');
    expect(rateBand(1_500)).toBe('15_19');
    expect(rateBand(2_400)).toBe('20_24');
    expect(rateBand(4_200)).toBe('30_plus');
  });
});
