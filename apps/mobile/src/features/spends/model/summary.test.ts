import { localDate } from '@paisaroll/engine';

import type { LocalEntry } from '@/core/outbox';
import { localSummary, type TrackerSummary } from './summary';

const asOf = Date.UTC(2026, 11, 10, 6, 0);

// PRD §6.19 AC1: ₹9,000 left on the 10th, 21 days to salary (today counts) → ₹428.57 a day.
const SUMMARY: TrackerSummary = {
  asOf: new Date(asOf).toISOString(),
  cycle: {
    start: '2026-12-01',
    end: '2026-12-31',
    nextSalaryDate: '2027-01-01',
    status: 'open',
    lateEntriesUntil: null,
  },
  balancePaise: 2_000_000,
  balanceUpdatedAt: new Date(asOf).toISOString(),
  outdated: null,
  billsDuePaise: 500_000,
  setAsidePaise: 600_000,
  leftUntilSalaryPaise: 900_000,
  perDayPaise: 42_857,
  daysToSalary: 22,
  spentPaise: 0,
  incomePaise: 0,
  lifestyleLeftPaise: 300_000,
  beyondRollPaise: 0,
};

const entry = (over: Partial<LocalEntry>): LocalEntry => ({
  id: 'x',
  type: 'expense',
  amountPaise: 25_000,
  category: 'food',
  incomeKind: null,
  note: null,
  entryDate: '2026-12-10',
  source: 'manual',
  occurredAt: asOf + 1,
  syncState: 'pending',
  rejectCode: null,
  ...over,
});

const today = localDate('2026-12-10');

describe('localSummary (PRD §6.18 rule 11)', () => {
  it('is the server summary when nothing is newer', () => {
    const s = localSummary(SUMMARY, [entry({ occurredAt: asOf - 1, syncState: 'synced' })], today);
    expect(s).toMatchObject({ leftPaise: 900_000, perDayPaise: 40_909, spentPaise: 0 });
  });

  it('takes a spend saved after the summary off at once (AC2)', () => {
    const s = localSummary(SUMMARY, [entry({})], today);
    expect(s.leftPaise).toBe(875_000);
    expect(s.balancePaise).toBe(1_975_000);
    expect(s.spentPaise).toBe(25_000);
    expect(s.daysToSalary).toBe(22);
    expect(s.perDayPaise).toBe(Math.floor(875_000 / 22));
  });

  it('adds income, ignores rejected entries, and floors ₹ a day at ₹0', () => {
    const s = localSummary(
      SUMMARY,
      [
        entry({ type: 'income', amountPaise: 100_000, category: null, incomeKind: 'gift' }),
        entry({
          id: 'r',
          syncState: 'rejected',
          rejectCode: 'cycle_closed',
          amountPaise: 9_999_900,
        }),
      ],
      today,
    );
    expect(s.leftPaise).toBe(1_000_000);
    expect(s.incomePaise).toBe(100_000);

    const over = localSummary(SUMMARY, [entry({ amountPaise: 1_000_000 })], today);
    expect(over.leftPaise).toBe(-100_000);
    expect(over.perDayPaise).toBe(0);
    // PRD §6.2: the balance is still above ₹0, so it's "₹0 a day", not "Update your balance".
    expect(over.updateBalance).toBe(false);
    const broke = localSummary(SUMMARY, [entry({ amountPaise: 2_000_000 })], today);
    expect(broke.balancePaise).toBe(0);
    expect(broke.updateBalance).toBe(true);
  });

  it('counts only spends dated in this cycle towards Spent', () => {
    const s = localSummary(SUMMARY, [entry({ entryDate: '2026-11-30' })], today);
    expect(s.spentPaise).toBe(0);
    expect(s.leftPaise).toBe(875_000);
  });

  it('takes lifestyle spends off Lifestyle left, and shows what goes beyond the Roll', () => {
    const s = localSummary(SUMMARY, [entry({ category: 'fun', amountPaise: 100_000 })], today);
    expect(s.lifestyleLeftPaise).toBe(200_000);
    expect(s.beyondRollPaise).toBe(0);
    const over = localSummary(
      SUMMARY,
      [entry({ category: 'shopping', amountPaise: 350_000 })],
      today,
    );
    expect(over.lifestyleLeftPaise).toBe(0);
    expect(over.beyondRollPaise).toBe(50_000);
    // Food is Daily needs, not Lifestyle.
    expect(localSummary(SUMMARY, [entry({})], today).lifestyleLeftPaise).toBe(300_000);
  });

  it('has no Lifestyle left on the skip path (no quiz plan)', () => {
    const skip = { ...SUMMARY, lifestyleLeftPaise: null };
    expect(localSummary(skip, [entry({ category: 'fun' })], today).lifestyleLeftPaise).toBeNull();
  });

  // PROPOSED (categories §8.4; PRD §6.18 rule 2): an investment leaves the balance at once; what is
  // left until salary waits for the server, which knows how much planned Investing it covers.
  it('takes an investment off the balance only, never off Spent or Lifestyle left', () => {
    const s = localSummary(
      SUMMARY,
      [entry({ type: 'investment', category: null, amountPaise: 200_000 })],
      today,
    );
    expect(s.balancePaise).toBe(1_800_000);
    expect(s.leftPaise).toBe(900_000);
    expect(s.spentPaise).toBe(0);
    expect(s.incomePaise).toBe(0);
    expect(s.lifestyleLeftPaise).toBe(300_000);
  });

  // PROPOSED (categories §8.3): a refund for a Lifestyle category gives that room back.
  it('gives a Lifestyle refund back to Lifestyle left', () => {
    const spent = entry({ id: 's', category: 'shopping', amountPaise: 350_000 });
    const refund = entry({
      id: 'r',
      type: 'income',
      incomeKind: 'refund',
      category: 'shopping',
      amountPaise: 100_000,
    });
    const s = localSummary(SUMMARY, [spent, refund], today);
    expect(s.lifestyleLeftPaise).toBe(50_000);
    expect(s.beyondRollPaise).toBe(0);
    expect(s.incomePaise).toBe(100_000);
    // A refund for Food (Daily needs) leaves Lifestyle left alone.
    const food = localSummary(SUMMARY, [{ ...refund, category: 'food' }], today);
    expect(food.lifestyleLeftPaise).toBe(300_000);
  });
});
