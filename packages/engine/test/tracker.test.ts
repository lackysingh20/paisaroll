import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { localDate as d } from '../src/dates';
import { rupees } from '../src/money';
import {
  cycleOf,
  currentBalance,
  leftUntilSalary,
  perDay,
  salaryCreditDue,
  type TrackerEntry,
} from '../src/tracker';

describe('cycle (SH §10.7)', () => {
  it('runs from salary day to the day before the next salary day', () => {
    expect(cycleOf(d('2026-11-15'), 1)).toEqual({
      start: '2026-11-01',
      end: '2026-11-30',
      nextSalary: '2026-12-01',
    });
    expect(cycleOf(d('2026-12-01'), 1).start).toBe('2026-12-01');
    expect(cycleOf(d('2026-12-04'), 5)).toEqual({
      start: '2026-11-05',
      end: '2026-12-04',
      nextSalary: '2026-12-05',
    });
  });

  it('rejects a salary day outside 1–31', () => {
    expect(() => cycleOf(d('2026-12-01'), 0)).toThrow(RangeError);
    expect(() => cycleOf(d('2026-12-01'), 32)).toThrow(RangeError);
    expect(() => cycleOf(d('2026-12-01'), 1.5)).toThrow(RangeError);
  });

  it('salary day 29–31 falls on the last day of a short month', () => {
    expect(cycleOf(d('2027-02-10'), 31)).toEqual({
      start: '2027-01-31',
      end: '2027-02-27',
      nextSalary: '2027-02-28',
    });
    expect(cycleOf(d('2027-02-28'), 30).start).toBe('2027-02-28');
    expect(cycleOf(d('2027-03-15'), 30)).toEqual({
      start: '2027-02-28',
      end: '2027-03-29',
      nextSalary: '2027-03-30',
    });
  });

  it('every day belongs to exactly one cycle (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3_000 }), fc.integer({ min: 1, max: 31 }), (n, sd) => {
        const day = d(new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10));
        const c = cycleOf(day, sd);
        expect(c.start <= day && day <= c.end).toBe(true);
        expect(cycleOf(c.nextSalary, sd).start).toBe(c.nextSalary);
      }),
    );
  });
});

describe('salary credit (SH §10.7)', () => {
  it('needs an expense logged in the 5 days before salary day', () => {
    const salaryDate = d('2026-12-01');
    expect(salaryCreditDue(salaryDate, [d('2026-11-26')])).toBe(true);
    expect(salaryCreditDue(salaryDate, [d('2026-11-30')])).toBe(true);
    expect(salaryCreditDue(salaryDate, [d('2026-11-25')])).toBe(false);
    expect(salaryCreditDue(salaryDate, [d('2026-12-01')])).toBe(false);
    expect(salaryCreditDue(salaryDate, [])).toBe(false);
  });
});

const spend = (inr: number, on: string, loggedAt = 0, loggedOn = on): TrackerEntry => ({
  kind: 'expense',
  amount: rupees(inr),
  on: d(on),
  loggedOn: d(loggedOn),
  loggedAt,
});

describe('balance (SH §10.7)', () => {
  const base = {
    balance: { amount: rupees(20_000), setOn: d('2026-11-20'), setAt: 1_000 },
    salary: rupees(50_000),
    salaryDay: 1,
  };

  it('last balance + salary credits + income − expenses since then', () => {
    const r = currentBalance({
      ...base,
      today: d('2026-12-03'),
      entries: [
        spend(500, '2026-11-28'),
        { ...spend(2_000, '2026-12-02'), kind: 'income' },
        spend(1_000, '2026-12-02'),
      ],
    });
    expect(r).toEqual({
      balance: rupees(20_000 + 50_000 + 2_000 - 500 - 1_000),
      credited: ['2026-12-01'],
      skipped: [],
      outdated: false,
    });
  });

  it('no expense in the 5 days before salary day: salary not added, balance outdated', () => {
    const r = currentBalance({
      ...base,
      today: d('2026-12-03'),
      entries: [spend(500, '2026-11-21')],
    });
    expect(r.balance).toBe(rupees(19_500));
    expect(r.skipped).toEqual(['2026-12-01']);
    expect(r.outdated).toBe(true);
  });

  it('spends dated before the balance are already in it, including earlier the same day', () => {
    const r = currentBalance({
      ...base,
      today: d('2026-11-22'),
      entries: [
        spend(500, '2026-11-19', 5_000, '2026-11-21'), // "kal 500 petrol", logged later
        spend(300, '2026-11-20', 900), // same day, logged before the balance was set
        spend(200, '2026-11-20', 1_100), // same day, logged after
        spend(100, '2026-11-21', 5_000),
      ],
    });
    expect(r.balance).toBe(rupees(20_000 - 200 - 100));
  });

  it('outdated when the balance is 8+ days old with no entries since it was set', () => {
    const at = (today: string, entries: TrackerEntry[] = []) =>
      currentBalance({ ...base, salaryDay: 15, today: d(today), entries }).outdated;
    expect(at('2026-11-27')).toBe(false);
    expect(at('2026-11-28')).toBe(true);
    expect(at('2026-11-28', [spend(50, '2026-11-25', 2_000)])).toBe(false);
  });

  it('a balance set on salary day already includes that salary', () => {
    const r = currentBalance({
      ...base,
      balance: { amount: rupees(70_000), setOn: d('2026-12-01'), setAt: 1 },
      today: d('2026-12-02'),
      entries: [],
    });
    expect(r.balance).toBe(rupees(70_000));
    expect(r.credited).toEqual([]);
  });

  it('a deleted entry is simply absent: its effect is reversed', () => {
    const entries = [spend(500, '2026-11-25'), spend(700, '2026-11-26')];
    const all = currentBalance({ ...base, today: d('2026-11-27'), entries }).balance;
    const one = currentBalance({
      ...base,
      today: d('2026-11-27'),
      entries: entries.slice(1),
    }).balance;
    expect(one - all).toBe(rupees(500));
  });
});

describe('left until salary and ₹ a day (SH §10.7)', () => {
  it('left until salary = balance − bills due − set-aside not yet deposited', () => {
    expect(
      leftUntilSalary({
        balance: rupees(30_000),
        billsDue: rupees(2_000),
        setAsideRemaining: rupees(7_500),
      }),
    ).toBe(rupees(20_500));
  });

  it('₹ a day = left ÷ days to salary, today counting', () => {
    expect(perDay(rupees(20_500), d('2026-12-01'), 1)).toEqual({
      perDay: rupees(661.29),
      daysToSalary: 31,
      updateBalance: false,
    });
    expect(perDay(rupees(1_000), d('2026-12-31'), 1)).toEqual({
      perDay: rupees(1_000),
      daysToSalary: 1,
      updateBalance: false,
    });
  });

  it('never below ₹0: a negative amount asks the user to update the balance', () => {
    expect(perDay(rupees(-1), d('2026-12-10'), 1)).toEqual({
      perDay: 0,
      daysToSalary: 22,
      updateBalance: true,
    });
  });
});
