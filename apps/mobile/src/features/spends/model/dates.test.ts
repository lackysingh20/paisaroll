import { localDate } from '@paisaroll/engine';

import {
  allowedEntryDates,
  cycleRange,
  dayHeading,
  istClock,
  istToday,
  salaryDayOf,
} from './dates';

const d = localDate;

describe('istToday', () => {
  it('is the Asia/Kolkata date, not the UTC date', () => {
    // 2026-12-05 20:00 UTC is 6 Dec 01:30 in IST.
    expect(istToday(Date.UTC(2026, 11, 5, 20, 0))).toBe('2026-12-06');
    // 2026-12-05 18:29 UTC is 5 Dec 23:59 in IST.
    expect(istToday(Date.UTC(2026, 11, 5, 18, 29))).toBe('2026-12-05');
  });
});

describe('istClock', () => {
  it('reads 12-hour IST time and drops ":00" (copy-style §8)', () => {
    expect(istClock(Date.UTC(2026, 11, 5, 7, 45))).toEqual({ hour: 1, minute: 15, pm: true });
    expect(istClock(Date.UTC(2026, 11, 5, 3, 30))).toEqual({ hour: 9, minute: 0, pm: false });
    expect(istClock(Date.UTC(2026, 11, 5, 18, 30))).toEqual({ hour: 12, minute: 0, pm: false });
  });
});

describe('allowedEntryDates', () => {
  it('offers today back to the cycle start, newest first, never the future', () => {
    expect(allowedEntryDates(d('2026-12-12'), 1)).toEqual([
      '2026-12-12',
      '2026-12-11',
      '2026-12-10',
      '2026-12-09',
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
      '2026-12-04',
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
    ]);
  });

  it('adds the cycle that just closed until salary day + 6 (CL 63)', () => {
    const onDay7 = allowedEntryDates(d('2026-12-07'), 1);
    expect(onDay7[0]).toBe('2026-12-07');
    expect(onDay7).toContain('2026-12-01');
    expect(onDay7).toContain('2026-11-01');
    expect(onDay7.at(-1)).toBe('2026-11-01');
    // From salary day + 7 the closed cycle is refused.
    expect(allowedEntryDates(d('2026-12-08'), 1).at(-1)).toBe('2026-12-01');
  });
});

describe('cycleRange', () => {
  it('formats a cycle inside one month without spaces (copy-style §8)', () => {
    expect(cycleRange(d('2026-11-01'), d('2026-11-30'), d('2026-11-20'))).toEqual({
      kind: 'sameMonth',
      startDay: 1,
      endDay: 30,
      month: 11,
      year: null,
    });
  });

  it('formats a cycle across months, and adds the year only when not this year', () => {
    expect(cycleRange(d('2026-11-28'), d('2026-12-27'), d('2026-12-01'))).toEqual({
      kind: 'twoMonths',
      startDay: 28,
      startMonth: 11,
      startYear: null,
      endDay: 27,
      endMonth: 12,
      endYear: null,
    });
    expect(cycleRange(d('2026-12-28'), d('2027-01-27'), d('2027-03-01'))).toEqual({
      kind: 'twoMonths',
      startDay: 28,
      startMonth: 12,
      startYear: 2026,
      endDay: 27,
      endMonth: 1,
      endYear: null,
    });
  });
});

describe('dayHeading', () => {
  it('says Today and Yesterday, else weekday, day and month', () => {
    expect(dayHeading(d('2026-12-05'), d('2026-12-05'))).toEqual({ kind: 'today' });
    expect(dayHeading(d('2026-12-04'), d('2026-12-05'))).toEqual({ kind: 'yesterday' });
    // 28 Nov 2026 is a Saturday.
    expect(dayHeading(d('2026-11-28'), d('2026-12-05'))).toEqual({
      kind: 'date',
      weekday: 6,
      day: 28,
      month: 11,
      year: null,
    });
    expect(dayHeading(d('2025-11-28'), d('2026-12-05'))).toMatchObject({ year: 2025 });
  });
});

describe('salaryDayOf', () => {
  it('recovers the salary day from a cycle, even when a short month clamped one end', () => {
    expect(salaryDayOf({ start: '2026-12-01', nextSalaryDate: '2027-01-01' })).toBe(1);
    expect(salaryDayOf({ start: '2026-11-30', nextSalaryDate: '2026-12-31' })).toBe(31);
    expect(salaryDayOf({ start: '2027-01-30', nextSalaryDate: '2027-02-28' })).toBe(30);
    expect(salaryDayOf({ start: '2027-02-28', nextSalaryDate: '2027-03-31' })).toBe(31);
  });
});
