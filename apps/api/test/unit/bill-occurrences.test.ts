import { localDate as d } from '@paisaroll/engine';
import { describe, expect, it } from 'vitest';
import {
  billState,
  unpaidDueDates,
  type BillTerms,
  type SettledOccurrence,
} from '../../src/modules/bills/occurrences';

const rent: BillTerms = { dueDay: 5, repeatsMonthly: true, startsOn: d('2026-11-20') };
const paid = (due: string, on = due): SettledOccurrence => ({
  dueDate: d(due),
  status: 'paid',
  settledOn: d(on),
});

// Owner ruling 2026-12-11: a bill shows its next due date and can be marked paid early; paid shows
// until that date passes; a missed date shows "Not marked paid yet" until the next one arrives.
describe('bill occurrences (owner ruling 2026-12-11)', () => {
  it('shows the first due date on or after the day the bill was added', () => {
    expect(billState(rent, [], d('2026-11-20'))).toEqual({
      current: { dueDate: '2026-12-05', status: 'unpaid', settledOn: null },
      nextDueDate: '2026-12-05',
    });
    const addedOnDueDay = { ...rent, startsOn: d('2026-12-05') };
    expect(billState(addedOnDueDay, [], d('2026-12-05')).current.dueDate).toBe('2026-12-05');
  });

  it('can be paid early; paid shows until the due date passes, then next month appears', () => {
    const rows = [paid('2026-12-05', '2026-12-03')];
    expect(billState(rent, rows, d('2026-12-03')).current).toEqual({
      dueDate: '2026-12-05',
      status: 'paid',
      settledOn: '2026-12-03',
    });
    expect(billState(rent, rows, d('2026-12-05')).current.status).toBe('paid');
    expect(billState(rent, rows, d('2026-12-06'))).toEqual({
      current: { dueDate: '2027-01-05', status: 'unpaid', settledOn: null },
      nextDueDate: '2027-01-05',
    });
  });

  it('keeps a missed due date until the next one arrives', () => {
    expect(billState(rent, [], d('2026-12-06'))).toEqual({
      current: { dueDate: '2026-12-05', status: 'unpaid', settledOn: null },
      nextDueDate: '2027-01-05',
    });
    expect(billState(rent, [], d('2027-01-04')).current.dueDate).toBe('2026-12-05');
    expect(billState(rent, [], d('2027-01-05')).current.dueDate).toBe('2027-01-05');
    // Marking the missed one paid (or skipping it) moves on to the next.
    const skipped = [{ ...paid('2026-12-05', '2026-12-10'), status: 'skipped' as const }];
    expect(billState(rent, skipped, d('2026-12-10')).current).toEqual({
      dueDate: '2027-01-05',
      status: 'unpaid',
      settledOn: null,
    });
  });

  it('uses the last day of a short month for due day 31', () => {
    const emi = { dueDay: 31, repeatsMonthly: true, startsOn: d('2027-02-01') };
    expect(billState(emi, [], d('2027-02-01')).current.dueDate).toBe('2027-02-28');
    expect(billState(emi, [paid('2027-02-28')], d('2027-03-01')).current.dueDate).toBe(
      '2027-03-31',
    );
  });

  it('keeps a one-off bill on its single due date', () => {
    const once = { dueDay: 10, repeatsMonthly: false, startsOn: d('2026-12-01') };
    expect(billState(once, [], d('2027-03-01'))).toEqual({
      current: { dueDate: '2026-12-10', status: 'unpaid', settledOn: null },
      nextDueDate: '2026-12-10',
    });
    expect(billState(once, [paid('2026-12-10')], d('2027-03-01')).current.status).toBe('paid');
  });

  it("a due-day edit doesn't turn this month's payment into a missed one", () => {
    // Paid on 3 Dec for the 5 Dec due date, then the due day moves to the 7th.
    const moved = { ...rent, dueDay: 7 };
    expect(
      billState(moved, [paid('2026-11-05'), paid('2026-12-05', '2026-12-03')], d('2026-12-04')),
    ).toEqual({
      current: { dueDate: '2026-12-07', status: 'paid', settledOn: '2026-12-03' },
      nextDueDate: '2026-12-07',
    });
  });

  it('lists the unpaid due dates in a range, from the day the bill was added', () => {
    expect(unpaidDueDates(rent, [], d('2026-11-01'), d('2027-01-01'))).toEqual(['2026-12-05']);
    expect(unpaidDueDates(rent, [], d('2026-12-01'), d('2027-02-06'))).toEqual([
      '2026-12-05',
      '2027-01-05',
      '2027-02-05',
    ]);
    expect(unpaidDueDates(rent, [paid('2026-12-05')], d('2026-12-01'), d('2027-01-01'))).toEqual(
      [],
    );
    const once = { dueDay: 10, repeatsMonthly: false, startsOn: d('2026-12-01') };
    expect(unpaidDueDates(once, [], d('2026-12-01'), d('2027-03-01'))).toEqual(['2026-12-10']);
  });
});
