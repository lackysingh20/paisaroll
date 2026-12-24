/**
 * Dates and salary cycles at the calendar's edges (engine-spec §11.2, §11.3, §11.7, §12.1, §12.4):
 * February, leap years, the 29th to 31st and midnight in India, for dates.ts and what calls it.
 * T-1 to T-15 are in golden/ and tracker.test.ts.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  clampedDate,
  dayOfWeek,
  daysBetween,
  daysInMonth,
  localDate as d,
  monthKey,
  type LocalDate,
} from '../src/dates';
import { samePoint } from '../src/analytics';
import { goalRewardCheck, monthsLeft, rewardReversalDue } from '../src/goals';
import { earn, noSpendCheck, noSpendHero } from '../src/habits';
import { rupees } from '../src/money';
import { currentBalance, cycleOf, entryDateStatus, perDay, salaryCreditDue } from '../src/tracker';

/** The start of each cycle from `from`, following nextSalary. */
function starts(from: string, salaryDay: number, count: number): string[] {
  const out: string[] = [];
  let c = cycleOf(d(from), salaryDay);
  for (let i = 0; i < count; i++) {
    out.push(c.start);
    c = cycleOf(c.nextSalary, salaryDay);
  }
  return out;
}

describe('dates.ts', () => {
  it('knows leap years, including the century rule', () => {
    expect([2024, 2026, 2028, 2000, 2100].map((y) => daysInMonth(y, 2))).toEqual([
      29, 28, 29, 29, 28,
    ]);
    expect(d('2028-02-29')).toBe('2028-02-29');
    for (const bad of [
      '2026-02-29',
      '2100-02-29',
      '2027-02-30',
      '2027-04-31',
      '2027-13-01',
      '2027-00-10',
      '2027-01-00',
    ])
      expect(() => d(bad), bad).toThrow(RangeError);
  });

  it('clamps the 29th to 31st to the end of a shorter month', () => {
    const ends = (day: number) =>
      [1, 2, 4, 12].map((month) => clampedDate(2027, month, day).slice(5));
    expect(ends(29)).toEqual(['01-29', '02-28', '04-29', '12-29']);
    expect(ends(30)).toEqual(['01-30', '02-28', '04-30', '12-30']);
    expect(ends(31)).toEqual(['01-31', '02-28', '04-30', '12-31']);
    expect(clampedDate(2028, 2, 31)).toBe('2028-02-29');
  });

  it('months overflow into the years either side', () => {
    expect(clampedDate(2026, 13, 31)).toBe('2027-01-31');
    expect(clampedDate(2027, 0, 31)).toBe('2026-12-31');
    expect(clampedDate(2027, -10, 31)).toBe('2026-02-28');
    expect(clampedDate(2027, 26, 31)).toBe('2029-02-28');
  });

  it('addMonths keeps the day, or the last day of a shorter month', () => {
    expect(addMonths(d('2027-01-31'), 1)).toBe('2027-02-28');
    expect(addMonths(d('2028-01-31'), 1)).toBe('2028-02-29');
    expect(addMonths(d('2028-02-29'), 12)).toBe('2029-02-28');
    expect(addMonths(d('2028-02-29'), 48)).toBe('2032-02-29');
    expect(addMonths(d('2027-03-31'), -1)).toBe('2027-02-28');
    expect(addMonths(d('2026-11-30'), 3)).toBe('2027-02-28');
    expect(addMonths(d('2026-12-31'), 1)).toBe('2027-01-31');
  });

  it('counts days across 29 February', () => {
    expect(addDays(d('2028-02-28'), 1)).toBe('2028-02-29');
    expect(addDays(d('2028-02-29'), 1)).toBe('2028-03-01');
    expect(addDays(d('2027-02-28'), 1)).toBe('2027-03-01');
    expect(daysBetween(d('2028-02-28'), d('2028-03-01'))).toBe(2);
    expect(daysBetween(d('2027-02-28'), d('2027-03-01'))).toBe(1);
    expect(daysBetween(d('2027-03-01'), d('2028-03-01'))).toBe(366);
    expect(dayOfWeek(d('2028-02-29'))).toBe(2); // a Tuesday
    expect(monthKey(d('2028-02-29'))).toBe('2028-02');
  });
});

describe('salary cycles', () => {
  it('the 29th, 30th and 31st through a February of 28 days', () => {
    expect(starts('2027-01-31', 29, 4)).toEqual([
      '2027-01-29',
      '2027-02-28',
      '2027-03-29',
      '2027-04-29',
    ]);
    expect(starts('2027-01-31', 30, 4)).toEqual([
      '2027-01-30',
      '2027-02-28',
      '2027-03-30',
      '2027-04-30',
    ]);
    expect(starts('2027-01-31', 31, 5)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });

  it('the 28th to 31st through a February of 29 days', () => {
    expect(starts('2028-01-31', 28, 3)).toEqual(['2028-01-28', '2028-02-28', '2028-03-28']);
    expect(starts('2028-01-31', 29, 3)).toEqual(['2028-01-29', '2028-02-29', '2028-03-29']);
    expect(starts('2028-01-31', 30, 3)).toEqual(['2028-01-30', '2028-02-29', '2028-03-30']);
    expect(starts('2028-01-31', 31, 3)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);
  });

  it('the day before, on and after a salary day moved to the end of February', () => {
    const start = (day: string) => cycleOf(d(day), 31).start;
    expect(['2027-02-27', '2027-02-28', '2027-03-01'].map(start)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-02-28',
    ]);
    expect(['2028-02-28', '2028-02-29', '2028-03-01'].map(start)).toEqual([
      '2028-01-31',
      '2028-02-29',
      '2028-02-29',
    ]);
  });

  it('across the year end', () => {
    expect(cycleOf(d('2027-01-04'), 5)).toEqual({
      start: '2026-12-05',
      end: '2027-01-04',
      nextSalary: '2027-01-05',
    });
    expect(cycleOf(d('2026-12-31'), 31)).toEqual({
      start: '2026-12-31',
      end: '2027-01-30',
      nextSalary: '2027-01-31',
    });
  });

  it('every salary day, every day of 2027 to 2028: cycles meet with no gap and no overlap', () => {
    for (let salaryDay = 1; salaryDay <= 31; salaryDay++) {
      let previous = cycleOf(d('2026-12-31'), salaryDay);
      for (let day = d('2027-01-01'); day <= '2028-12-31'; day = addDays(day, 1)) {
        const c = cycleOf(day, salaryDay);
        const label = `${day}, salary day ${salaryDay}`;
        const year = +c.start.slice(0, 4);
        const month = +c.start.slice(5, 7);
        expect(+c.start.slice(8), label).toBe(Math.min(salaryDay, daysInMonth(year, month)));
        const length = daysBetween(c.start, c.nextSalary);
        expect(length >= 28 && length <= 31, label).toBe(true);
        if (c.start !== previous.start) {
          expect(c.start, label).toBe(previous.nextSalary);
          expect(day, label).toBe(c.start);
          expect(addDays(previous.end, 1), label).toBe(c.start);
        }
        previous = c;
      }
    }
  });
});

describe('what uses the cycle', () => {
  it('₹ a day counts the days to a salary day moved to the end of February', () => {
    expect(perDay(rupees(1_000), d('2027-02-18'), 31)).toMatchObject({ perDay: rupees(100) }); // 10 days
    expect(perDay(rupees(1_100), d('2028-02-18'), 31)).toMatchObject({ perDay: rupees(100) }); // 11 days
    expect(perDay(rupees(1_000), d('2027-02-27'), 31)).toMatchObject({ perDay: rupees(1_000) }); // 1 day
    expect(perDay(rupees(3_100), d('2027-02-28'), 31)).toMatchObject({ perDay: rupees(100) }); // 31 days
  });

  it('salary is added on 28 February, once, for a salary day of 31', () => {
    const balanceOn = (today: string) =>
      currentBalance({
        balance: { amount: rupees(5_000), setOn: d('2027-02-20'), setAt: 0 },
        salary: rupees(50_000),
        salaryDay: 31,
        today: d(today),
        entries: [
          {
            kind: 'expense',
            amount: rupees(100),
            on: d('2027-02-25'),
            loggedOn: d('2027-02-25'),
            loggedAt: 1,
          },
        ],
      });
    expect(balanceOn('2027-02-27')).toMatchObject({ balance: rupees(4_900), credited: [] });
    for (const day of ['2027-02-28', '2027-03-01', '2027-03-30'])
      expect(balanceOn(day)).toMatchObject({ balance: rupees(54_900), credited: ['2027-02-28'] });
  });

  it('the 5 days before a 1 March salary day reach back across the leap day', () => {
    // 2028: 25, 26, 27, 28 and 29 February. 2027: 24 to 28 February.
    expect(salaryCreditDue(d('2028-03-01'), [d('2028-02-25')])).toBe(true);
    expect(salaryCreditDue(d('2028-03-01'), [d('2028-02-24')])).toBe(false);
    expect(salaryCreditDue(d('2027-03-01'), [d('2027-02-24')])).toBe(true);
    expect(salaryCreditDue(d('2027-03-01'), [d('2027-02-23')])).toBe(false);
  });

  it('late entries: 7 days from the salary day, across a leap February', () => {
    // Salary day 25: the cycle 01-25 … 02-24 closes on 02-25; the last day to add to it is 03-02.
    const status = (received: string) => entryDateStatus(d('2028-02-24'), d(received), 25);
    expect(status('2028-02-24')).toBe('current');
    expect(status('2028-03-02')).toBe('late_closed');
    expect(status('2028-03-03')).toBe('cycle_closed');
    // One day fewer in February, so one day later in March.
    const in2027 = (received: string) => entryDateStatus(d('2027-02-24'), d(received), 25);
    expect(in2027('2027-03-03')).toBe('late_closed');
    expect(in2027('2027-03-04')).toBe('cycle_closed');
  });

  it('"the same point" of a cycle counts days from its start, not calendar dates', () => {
    const past = {
      start: d('2027-01-31'),
      expenses: ['2027-01-31', '2027-02-01', '2027-02-02'].map((on) => ({
        amount: rupees(100),
        on: d(on),
        category: 'food' as const,
      })),
    };
    const cycle = cycleOf(d('2027-02-28'), 31);
    const upTo = (asOf: string) => samePoint(past, cycle, d(asOf)).map((e) => e.on);
    expect(upTo('2027-02-28')).toEqual(['2027-01-31']);
    expect(upTo('2027-03-01')).toEqual(['2027-01-31', '2027-02-01']);
  });

  it('30-day rules on goals run through February', () => {
    const tooNew = (created: string, today: string) =>
      goalRewardCheck({
        goalCreatedOn: d(created),
        target: rupees(2_000),
        depositDates: [1, 2, 3, 4].map((i) => addDays(d(created), i)),
        balance: { amount: rupees(2_000), setOn: d(today) },
        today: d(today),
      }).failed.includes('goal_too_new');
    expect(tooNew('2027-01-30', '2027-02-28')).toBe(true); // 29 days
    expect(tooNew('2027-01-30', '2027-03-01')).toBe(false); // 30 days
    expect(tooNew('2028-01-30', '2028-02-29')).toBe(false); // 30 days
    expect(rewardReversalDue(d('2028-02-15'), d('2028-03-16'))).toBe(true);
    expect(rewardReversalDue(d('2028-02-15'), d('2028-03-17'))).toBe(false);
    expect(monthsLeft(d('2028-02-29'), d('2029-02-28'))).toBe(12);
  });

  it('monthly coin limits follow the calendar month, not the salary cycle', () => {
    const eight = Array.from({ length: 8 }, (_, i) => {
      const on = addDays(d('2028-02-22'), i); // 22 to 29 February
      return earn([], { reason: 'no_spend_day', on, id: `e${i}` }).entry!;
    });
    expect(earn(eight, { reason: 'no_spend_day', on: d('2028-02-21'), id: 'x' }).limit).toBe(
      'per_month',
    );
    expect(earn(eight, { reason: 'no_spend_day', on: d('2028-03-01'), id: 'x' }).coins).toBe(5);
    // The badge follows the cycle: with salary day 31 all eight are not in one cycle.
    const days = eight.map((e) => e.on);
    expect(noSpendHero(days, cycleOf(d('2028-02-28'), 31))).toBe(false); // 7 of them
    expect(noSpendHero(days, cycleOf(d('2028-02-28'), 1))).toBe(true);
  });
});

describe('midnight in India', () => {
  /** The calendar date in India at an instant: what the engine's callers pass as "today". */
  const inIndia = (instant: string): LocalDate =>
    d(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(instant)));

  it('a new cycle starts at 00:00 IST, while it is still the day before in UTC', () => {
    const before = inIndia('2028-02-28T18:29:59.999Z');
    const after = inIndia('2028-02-28T18:30:00.000Z');
    expect([before, after]).toEqual(['2028-02-28', '2028-02-29']);
    expect(cycleOf(before, 31).start).toBe('2028-01-31');
    expect(cycleOf(after, 31).start).toBe('2028-02-29');
  });

  it('S-11: an entry a moment before midnight belongs to that day; a tap after it is for the next', () => {
    const day = inIndia('2026-12-06T18:29:59Z');
    const next = inIndia('2026-12-06T18:30:00Z');
    expect(addDays(day, 1)).toBe(next);
    expect(noSpendCheck({ day, today: next, expenseDays: [] })).toEqual({
      ok: false,
      reason: 'not_today',
    });
  });

  const TZ = process.env.TZ;
  afterEach(() => {
    if (TZ === undefined) delete process.env.TZ;
    else process.env.TZ = TZ;
  });

  it('gives the same dates whatever the machine’s time zone, daylight saving included', () => {
    const all = () => ({
      cycles: starts('2028-01-31', 31, 14),
      days: Array.from({ length: 366 }, (_, i) => addDays(d('2028-01-01'), i)),
      weekdays: Array.from({ length: 31 }, (_, i) => dayOfWeek(addDays(d('2028-03-01'), i))),
      gap: daysBetween(d('2028-03-01'), d('2028-11-30')),
      month: addMonths(d('2028-01-31'), 1),
    });
    process.env.TZ = 'UTC';
    const utc = all();
    for (const zone of ['Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
      process.env.TZ = zone;
      // The zone really changed: this is midnight UTC on another clock.
      expect(new Date('2028-01-01T00:00:00Z').getTimezoneOffset(), zone).not.toBe(0);
      expect(all(), zone).toEqual(utc);
    }
  });
});
