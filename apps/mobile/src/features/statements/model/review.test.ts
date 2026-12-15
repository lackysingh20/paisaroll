import type { LocalDate } from '@paisaroll/engine';

import type { StatementPreview } from '../data/preview';
import { applyBody, balanceIsRecent, initialReview } from './review';

const TODAY = '2026-12-10' as LocalDate;

const preview = (over: Partial<StatementPreview> = {}): StatementPreview => ({
  statementId: '0193a1b2-0000-7000-8000-0000000000aa',
  bank: 'HDFC',
  period: { from: '2026-06-01', to: '2026-12-06' },
  monthsCovered: 6,
  warnings: [],
  pattern: {
    averageMonthlySpendPaise: 3_200_000,
    monthlyTotals: [],
    topCategories: [],
    usualByCategory: [],
  },
  found: {
    salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
    bills: [
      { key: 'b1', name: 'Rent', amountPaise: 1_500_000, dayOfMonth: 5, category: 'rent' },
      { key: 'b2', name: 'Phone', amountPaise: 59_900, dayOfMonth: 12, category: 'bills' },
    ],
    closingBalance: { amountPaise: 2_100_000, on: '2026-12-06' },
  },
  thisCycleDebits: [
    {
      date: '2026-12-02',
      amountPaise: 25_000,
      category: 'food',
      description: 'SWIGGY XXXX',
      likelyDuplicate: false,
    },
    {
      date: '2026-12-03',
      amountPaise: 8_000,
      // The contract allows null (`Category.nullable()`); the generated type drops it.
      category: null as unknown as 'other',
      description: 'UPI XXXX',
      likelyDuplicate: true,
    },
  ],
  ...over,
});

const tracker = { savedSalaryPaise: 5_000_000, trackerSetUp: true, today: TODAY };
const noTracker = { savedSalaryPaise: null, trackerSetUp: false, today: TODAY };

describe('P-StmtReview rules (PRD §6.15)', () => {
  it('turns salary on when none is saved, off when it differs from the saved one', () => {
    expect(initialReview(preview(), noTracker).salaryOn).toBe(true);
    expect(initialReview(preview(), tracker).salaryOn).toBe(true);
    expect(initialReview(preview(), { ...tracker, savedSalaryPaise: 4_500_000 }).salaryOn).toBe(
      false,
    );
  });

  it('starts every bill on and "this cycle’s spends" off, with likely duplicates unticked', () => {
    const s = initialReview(preview(), tracker);
    expect(s.bills).toEqual({ b1: true, b2: true });
    expect(s.spendsOn).toBe(false);
    expect(s.spends).toEqual([true, false]);
  });

  it('offers the closing balance only if the statement ended in the last 7 days', () => {
    expect(balanceIsRecent(preview(), TODAY)).toBe(true);
    const old = preview({
      found: { ...preview().found, closingBalance: { amountPaise: 1, on: '2026-12-02' } },
    });
    expect(balanceIsRecent(old, TODAY)).toBe(false);
    expect(initialReview(old, tracker).balanceOn).toBe(false);
    expect(initialReview(preview(), tracker).balanceOn).toBe(true);
  });

  it('applies only what is ticked; spends only when their row is on', () => {
    const p = preview();
    const s = initialReview(p, { ...tracker, savedSalaryPaise: 4_500_000 });
    expect(applyBody(p, { ...s, bills: { b1: true, b2: false } }, tracker)).toEqual({
      body: {
        bills: [p.found.bills[0]],
        balancePaise: 2_100_000,
        spends: [],
      },
    });
    expect(
      applyBody(p, { ...s, salaryOn: true, spendsOn: true, balanceOn: false }, tracker),
    ).toEqual({
      body: {
        salary: { amountPaise: 5_000_000, dayOfMonth: 1 },
        bills: p.found.bills,
        spends: [
          { date: '2026-12-02', amountPaise: 25_000, category: 'food', note: 'SWIGGY XXXX' },
        ],
      },
    });
  });

  it('uses the typed balance when the statement is older, and files an uncategorised spend as Other', () => {
    const p = preview({
      found: { ...preview().found, closingBalance: { amountPaise: 1, on: '2026-11-20' } },
    });
    const s = initialReview(p, tracker);
    const body = applyBody(
      p,
      { ...s, balanceText: '12,345', spendsOn: true, spends: [false, true] },
      tracker,
    );
    expect(body).toMatchObject({
      body: {
        balancePaise: 1_234_500,
        spends: [{ date: '2026-12-03', amountPaise: 8_000, category: 'other', note: 'UPI XXXX' }],
      },
    });
  });

  it('needs salary and today’s balance to set up a tracker', () => {
    const p = preview();
    const s = initialReview(p, noTracker);
    expect(applyBody(p, { ...s, salaryOn: false }, noTracker)).toEqual({ problem: 'setupNeeds' });
    expect(applyBody(p, { ...s, balanceOn: false }, noTracker)).toEqual({ problem: 'setupNeeds' });
    expect('body' in applyBody(p, s, noTracker)).toBe(true);
  });
});
