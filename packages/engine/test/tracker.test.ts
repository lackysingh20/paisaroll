import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addDays, localDate as d } from '../src/dates';
import { rupees } from '../src/money';
import {
  LATE_ENTRY_DAYS,
  cycleOf,
  currentBalance,
  entryDateStatus,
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

  it('T-4, T-5, T-5a: a "No spend today" tap logged in the window also counts (CL 33, D-24)', () => {
    const base = {
      balance: { amount: rupees(10_000), setOn: d('2026-11-20'), setAt: 0 },
      salary: rupees(50_000),
      salaryDay: 1,
      today: d('2026-12-01'),
    };
    const t4 = currentBalance({ ...base, entries: [spend(100, '2026-11-26')] });
    expect(t4.credited).toEqual(['2026-12-01']);
    const t5 = currentBalance({ ...base, entries: [spend(100, '2026-11-25')] });
    expect(t5).toMatchObject({ skipped: ['2026-12-01'], outdated: true });
    const t5a = currentBalance({
      ...base,
      entries: [spend(100, '2026-11-25')],
      noSpendLoggedOn: [d('2026-11-28')],
    });
    expect(t5a).toMatchObject({ credited: ['2026-12-01'], skipped: [], outdated: false });
    expect(t5a.balance).toBe(rupees(10_000 + 50_000 - 100));
    // a tap outside the window doesn't count
    expect(
      currentBalance({ ...base, entries: [], noSpendLoggedOn: [d('2026-11-25')] }).skipped,
    ).toEqual(['2026-12-01']);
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

  it('a salary change applies from the next salary day (SH §10.7 edge cases)', () => {
    const logged = ['2026-11-30', '2026-12-31', '2027-01-31'].map((x) => spend(0.01, x));
    const at = (salaryChanges: { on: string; amount: number }[]) =>
      currentBalance({
        ...base,
        today: d('2027-02-01'),
        entries: logged,
        salaryChanges: salaryChanges.map((c) => ({ on: d(c.on), amount: rupees(c.amount) })),
      });
    const before = rupees(20_000 - 0.03);
    // no change: three credits of ₹50,000
    expect(at([]).balance).toBe(before + 3 * rupees(50_000));
    // changed mid-cycle on 12-10: the 12-01 credit is the old salary, 01-01 and 02-01 the new
    expect(at([{ on: '2026-12-10', amount: 60_000 }]).balance).toBe(
      before + rupees(50_000) + 2 * rupees(60_000),
    );
    // changed on salary day itself: that day's 00:05 credit is already done; it applies next time
    expect(at([{ on: '2027-01-01', amount: 60_000 }]).balance).toBe(
      before + 2 * rupees(50_000) + rupees(60_000),
    );
    // several changes: each credit uses the latest change saved before its salary day
    expect(
      at([
        { on: '2026-12-10', amount: 60_000 },
        { on: '2026-12-20', amount: 55_000 },
        { on: '2027-01-15', amount: 70_000 },
      ]).balance,
    ).toBe(before + rupees(50_000) + rupees(55_000) + rupees(70_000));
    // the order the changes are listed in doesn't matter, only the dates they were saved
    expect(
      at([
        { on: '2027-01-15', amount: 70_000 },
        { on: '2026-12-20', amount: 55_000 },
        { on: '2026-12-10', amount: 60_000 },
      ]).balance,
    ).toBe(before + rupees(50_000) + rupees(55_000) + rupees(70_000));
    // a change saved before the balance was set is already in the salary credited after it
    expect(at([{ on: '2026-11-01', amount: 40_000 }]).balance).toBe(before + 3 * rupees(40_000));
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

describe('entries dated in the cycle that just closed (CL 63, engine-spec §11.7)', () => {
  it('T-10, T-11: the closed cycle takes entries until salary day + 6 (PROPOSED boundary, G26)', () => {
    expect(LATE_ENTRY_DAYS).toBe(7);
    expect(entryDateStatus(d('2026-11-30'), d('2026-12-07'), 1)).toBe('late_closed');
    expect(entryDateStatus(d('2026-11-30'), d('2026-12-08'), 1)).toBe('cycle_closed');
  });

  it('T-12: two cycles back is closed', () => {
    expect(entryDateStatus(d('2026-10-31'), d('2026-12-02'), 1)).toBe('cycle_closed');
    // the first day of the cycle that just closed is still open; the day before it is not
    expect(entryDateStatus(d('2026-11-01'), d('2026-12-02'), 1)).toBe('late_closed');
  });

  it('T-13: a date after the day it is received is refused', () => {
    expect(entryDateStatus(d('2026-12-08'), d('2026-12-07'), 1)).toBe('entry_date_in_future');
  });

  it('T-14: the current cycle is open, including salary day and the day it is received', () => {
    expect(entryDateStatus(d('2026-12-05'), d('2026-12-07'), 1)).toBe('current');
    expect(entryDateStatus(d('2026-12-01'), d('2026-12-07'), 1)).toBe('current');
    expect(entryDateStatus(d('2026-12-07'), d('2026-12-07'), 1)).toBe('current');
    expect(entryDateStatus(d('2026-12-20'), d('2026-12-20'), 1)).toBe('current');
  });

  it('T-15: salary day 31 in February (cycle 01-31 … 02-27 closes on 02-28)', () => {
    expect(entryDateStatus(d('2026-02-27'), d('2026-03-06'), 31)).toBe('late_closed');
    expect(entryDateStatus(d('2026-02-27'), d('2026-03-07'), 31)).toBe('cycle_closed');
  });

  it('mid-cycle the cycle before is closed (the window is only the first 7 days)', () => {
    expect(entryDateStatus(d('2026-11-30'), d('2026-12-20'), 1)).toBe('cycle_closed');
  });

  it('every date gets exactly the status its cycle implies (property)', () => {
    const day = fc.integer({ min: 0, max: 3_000 }).map((n) => addDays(d('2025-01-01'), n));
    fc.assert(
      fc.property(
        day,
        fc.integer({ min: -70, max: 5 }),
        fc.integer({ min: 1, max: 31 }),
        (rec, back, sd) => {
          const entry = addDays(rec, back);
          const status = entryDateStatus(entry, rec, sd);
          const cur = cycleOf(rec, sd);
          const prev = cycleOf(addDays(cur.start, -1), sd);
          const expected =
            entry > rec
              ? 'entry_date_in_future'
              : entry >= cur.start
                ? 'current'
                : entry >= prev.start && rec <= addDays(cur.start, LATE_ENTRY_DAYS - 1)
                  ? 'late_closed'
                  : 'cycle_closed';
          expect(status).toBe(expected);
        },
      ),
      { numRuns: 2_000 },
    );
  });
});
