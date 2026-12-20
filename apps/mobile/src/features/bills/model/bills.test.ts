import { localDate } from '@paisaroll/engine';

import {
  billCategories,
  dueDayError,
  dueStatus,
  nameError,
  sortBills,
  upcomingBills,
  type Bill,
} from './bills';

const bill = (id: string, dueDate: string, status: Bill['current']['status'] = 'unpaid'): Bill => ({
  id,
  name: id,
  amountPaise: 100_000,
  dueDay: +dueDate.slice(8, 10),
  repeatsMonthly: true,
  category: 'bills',
  remind: true,
  source: 'manual',
  nextDueDate: dueDate,
  current: { dueDate, status, settledOn: status === 'unpaid' ? null : '2026-12-09' },
});

const today = localDate('2026-12-10');

describe('P-Bills rules (PRD §6.16)', () => {
  it('says when a bill is due, with no "overdue" alarm', () => {
    expect(dueStatus(bill('a', '2026-12-10'), today)).toEqual({ kind: 'today' });
    expect(dueStatus(bill('a', '2026-12-12'), today)).toEqual({ kind: 'inDays', count: 2 });
    expect(dueStatus(bill('a', '2026-12-20'), today)).toEqual({ kind: 'on', date: '2026-12-20' });
    expect(dueStatus(bill('a', '2026-12-05'), today)).toEqual({ kind: 'notMarkedPaid' });
    expect(dueStatus(bill('a', '2026-12-05', 'paid'), today)).toEqual({
      kind: 'paid',
      on: '2026-12-09',
    });
    expect(dueStatus(bill('a', '2026-12-05', 'skipped'), today)).toEqual({ kind: 'skipped' });
  });

  it('lists unpaid bills first by due date; paid and skipped ones go to their own group', () => {
    const { unpaid, settled } = sortBills([
      bill('rent', '2026-12-20'),
      bill('paid', '2026-12-01', 'paid'),
      bill('wifi', '2026-12-05'),
      bill('emi', '2026-12-12'),
    ]);
    expect(unpaid.map((b) => b.id)).toEqual(['wifi', 'emi', 'rent']);
    expect(settled.map((b) => b.id)).toEqual(['paid']);
  });

  it('checks the name (2–30) and due day (1–31), and offers Bills, Rent and EMIs first (PRD §6.17)', () => {
    expect(nameError('')).toBe('required');
    expect(nameError('W')).toBe('length');
    expect(nameError('Wifi')).toBeNull();
    expect(nameError('x'.repeat(31))).toBe('length');
    expect(dueDayError(null)).toBe('required');
    expect(dueDayError(31)).toBeNull();
    expect(billCategories().slice(0, 3)).toEqual(['bills', 'rent', 'emis']);
    expect(billCategories()).toHaveLength(11);
  });
});

describe('upcoming bills on P-Spends (PRD §6.6 row 5)', () => {
  it('the next 3 unpaid bills due before the next salary, by due date', () => {
    const bills = [
      bill('rent', '2026-12-20'),
      bill('paid', '2026-12-11', 'paid'),
      bill('missed', '2026-12-05'),
      bill('emi', '2026-12-12'),
      bill('wifi', '2026-12-28'),
      bill('january', '2027-01-01'),
    ];
    expect(upcomingBills(bills, '2027-01-01').map((b) => b.id)).toEqual(['missed', 'emi', 'rent']);
    expect(upcomingBills(bills.slice(0, 2), '2027-01-01').map((b) => b.id)).toEqual(['rent']);
  });

  it('leaves out bills due on or after the next salary day', () => {
    const bills = [
      bill('january', '2027-01-01'),
      bill('rent', '2026-12-20'),
      bill('feb', '2027-02-01'),
    ];
    expect(upcomingBills(bills, '2027-01-01').map((b) => b.id)).toEqual(['rent']);
  });

  it('with no salary date known, the next 3 unpaid bills', () => {
    expect(
      upcomingBills([bill('a', '2027-02-01'), bill('b', '2027-01-01')], null).map((b) => b.id),
    ).toEqual(['b', 'a']);
  });
});
