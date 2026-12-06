import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addDays, dayOfWeek, daysBetween, daysInMonth, localDate, monthKey } from '../src/dates';

describe('local dates', () => {
  it('validates ISO calendar dates', () => {
    expect(localDate('2026-02-28')).toBe('2026-02-28');
    expect(() => localDate('2026-02-29')).toThrow(RangeError);
    expect(() => localDate('2026-2-1')).toThrow(RangeError);
  });

  it('adds days across months, years and leap days', () => {
    expect(addDays(localDate('2026-12-31'), 1)).toBe('2027-01-01');
    expect(addDays(localDate('2028-03-01'), -1)).toBe('2028-02-29');
    expect(daysBetween(localDate('2026-11-01'), localDate('2026-12-01'))).toBe(30);
  });

  it('month lengths and keys', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(monthKey(localDate('2026-12-05'))).toBe('2026-12');
  });

  it('addDays and daysBetween agree (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 40_000 }),
        fc.integer({ min: -800, max: 800 }),
        (d, n) => {
          const a = addDays(localDate('2000-01-01'), d);
          expect(daysBetween(a, addDays(a, n))).toBe(n);
        },
      ),
    );
  });
});

describe('dayOfWeek', () => {
  it('0 is Sunday, 6 is Saturday', () => {
    expect(dayOfWeek(localDate('2026-11-01'))).toBe(0);
    expect(dayOfWeek(localDate('2026-11-07'))).toBe(6);
    expect(dayOfWeek(localDate('2024-02-29'))).toBe(4);
  });
});
