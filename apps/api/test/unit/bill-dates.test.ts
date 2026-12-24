import { addDays, localDate as d, type LocalDate } from '@paisaroll/engine';
import { describe, expect, it } from 'vitest';
import {
  billState,
  unpaidDueDates,
  type BillTerms,
  type SettledOccurrence,
} from '../../src/modules/bills/occurrences';

/** PRD §6.17: due day 1–31, and 31 is the last day of the month. 2027 is common, 2028 a leap year. */
const LAST_DAYS = {
  2027: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
  2028: [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
};
const pad = (n: number) => String(n).padStart(2, '0');
const monthly = (dueDay: number, startsOn = '2027-01-01'): BillTerms => ({
  dueDay,
  repeatsMonthly: true,
  startsOn: d(startsOn),
});
const paid = (due: string, on = due): SettledOccurrence => ({
  dueDate: d(due),
  status: 'paid',
  settledOn: d(on),
});
const expected = (dueDay: number) =>
  Object.entries(LAST_DAYS).flatMap(([y, days]) =>
    days.map((last, m) => `${y}-${pad(m + 1)}-${pad(Math.min(dueDay, last))}`),
  );

describe('due dates across months with 28 to 31 days', () => {
  it.each([1, 15, 28, 29, 30, 31])('due day %i falls once in each of 24 months', (dueDay) => {
    expect(unpaidDueDates(monthly(dueDay), [], d('2027-01-01'), d('2029-01-01'))).toEqual(
      expected(dueDay),
    );
  });

  // The day-by-day view and the list must never disagree, or a bill shows one date and reminds on
  // another.
  it.each([1, 28, 29, 30, 31])(
    'due day %i: the date shown each day is the next in the list',
    (n) => {
      const dates = expected(n);
      for (let day = d('2027-01-01'); day < '2028-12-01'; day = addDays(day, 1)) {
        const next = dates.find((x) => x >= day)!;
        const before = dates.filter((x) => x < day).at(-1);
        const settled = before ? [paid(before)] : [];
        expect(billState(monthly(n), settled, day), day).toEqual({
          current: { dueDate: next, status: 'unpaid', settledOn: null },
          nextDueDate: next,
        });
        // Missed instead: the old date stays until the day the next one arrives.
        expect(billState(monthly(n), [], day).current.dueDate, day).toBe(
          next === day || !before ? next : before,
        );
      }
    },
  );

  it('a bill on the 31st paid every month is never owed twice or skipped', () => {
    const rows = expected(31).map((x) => paid(x, addDays(d(x), -2)));
    expect(unpaidDueDates(monthly(31), rows, d('2027-01-01'), d('2029-01-01'))).toEqual([]);
    // Paid on 28 February covers February alone.
    const feb = [paid('2027-02-28')];
    expect(
      unpaidDueDates(monthly(31, '2027-02-01'), feb, d('2027-02-01'), d('2027-05-01')),
    ).toEqual(['2027-03-31', '2027-04-30']);
  });

  it.each([
    ['2027-02-28', 31, '2027-02-28'], // added on the short month's last day
    ['2027-03-01', 31, '2027-03-31'],
    ['2027-04-30', 31, '2027-04-30'],
    ['2028-02-28', 31, '2028-02-29'],
    ['2028-02-29', 30, '2028-02-29'],
    ['2027-12-31', 1, '2028-01-01'], // over the year end
    ['2027-12-31', 31, '2027-12-31'],
  ])('added on %s with due day %i, it is first due on %s', (added, dueDay, due) => {
    for (const repeatsMonthly of [true, false])
      expect(
        billState({ ...monthly(dueDay, added), repeatsMonthly }, [], d(added)).current.dueDate,
      ).toBe(due);
  });

  it('a one-off bill on the 31st, added in February, is due once', () => {
    const once: BillTerms = { ...monthly(31, '2027-02-10'), repeatsMonthly: false };
    expect(unpaidDueDates(once, [], d('2027-01-01'), d('2028-01-01'))).toEqual(['2027-02-28']);
    expect(billState(once, [], d('2027-03-31') as LocalDate).current.dueDate).toBe('2027-02-28');
  });
});
