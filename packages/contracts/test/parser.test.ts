import { describe, expect, it } from 'vitest';
import { ParseResult, ParserErrorBody } from '../src/internal';

const valid = {
  bank: 'HDFC',
  period: { from: '2026-06-01', to: '2026-11-30' },
  months_covered: 6,
  transactions: [
    {
      date: '2026-11-01',
      description_masked: 'UPI-SWIGGY-xxxx1234',
      amount_paise: 24000,
      direction: 'debit',
      balance_paise: 1250000,
      category: 'food',
      kind: 'spend',
      is_salary: false,
      bill_key: null,
    },
  ],
  salary: { amount_paise: 5000000, day_of_month: 1 },
  bills: [
    { key: 'airtel', name: 'Airtel', amount_paise: 59900, day_of_month: 12, category: 'bills' },
  ],
  pattern: {
    average_monthly_debit_paise: 2350000,
    monthly_totals: [{ month: '2026-11', debit_paise: 2400000, partial: false }],
    average_by_category: [{ category: 'food', amount_paise: 650000 }],
    top_categories: [{ category: 'food', amount_paise: 640012, percent: 27 }],
  },
  closing_balance_paise: null,
  warnings: [],
};

describe('statement parser mirror', () => {
  it('accepts a response shaped like the parser sends', () => {
    expect(ParseResult.parse(valid)).toEqual(valid);
  });

  it('rejects float paise', () => {
    const bad = structuredClone(valid);
    bad.transactions[0]!.amount_paise = 240.5;
    expect(ParseResult.safeParse(bad).success).toBe(false);
  });

  it('rejects fewer than 3 months', () => {
    expect(ParseResult.safeParse({ ...valid, months_covered: 2 }).success).toBe(false);
  });

  it('knows the parser error codes', () => {
    expect(ParserErrorBody.parse({ code: 'password_required', message: 'x' }).code).toBe(
      'password_required',
    );
    expect(ParserErrorBody.safeParse({ code: 'nope', message: 'x' }).success).toBe(false);
  });
});
