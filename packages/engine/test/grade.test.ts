import { describe, expect, it } from 'vitest';
import {
  GRADE_CONFIG,
  overallGrade,
  reportCard,
  samePoint,
  type PastCycle,
} from '../src/analytics';
import type { CategoryId } from '../src/categories';
import { addDays, localDate as d, type LocalDate } from '../src/dates';
import { cycleOf } from '../src/tracker';
import { rupees as R } from '../src/money';

const e = (on: LocalDate, rs: number, category: CategoryId) => ({ amount: R(rs), on, category });
const past = (
  start: string,
  food: number,
  extra: { on: number; rs: number; c: CategoryId }[] = [],
) => {
  const s = d(start);
  return {
    start: s,
    expenses: [e(s, food, 'food'), ...extra.map((x) => e(addDays(s, x.on), x.rs, x.c))],
  } satisfies PastCycle;
};
const PREV = [past('2026-08-01', 900), past('2026-09-01', 1_000), past('2026-10-01', 1_100)];
const NOV = { start: d('2026-11-01'), end: d('2026-11-30') };
const closed = (expenses: ReturnType<typeof e>[], previous: PastCycle[] = PREV) =>
  reportCard({ cycle: NOV, asOf: NOV.end, expenses, previous });
const gradeOf = (food: number) => {
  const r = closed([e(NOV.start, food, 'food')]);
  if (r.status !== 'ready') throw new Error('not ready');
  return r.categories.find((c) => c.category === 'food')!.grade;
};

describe('report card: building the baseline (conflict log 32)', () => {
  it('needs three full cycles; until then it is "building your baseline", not a grade', () => {
    for (const n of [0, 1, 2]) {
      expect(closed([e(NOV.start, 500, 'food')], PREV.slice(0, n))).toEqual({
        status: 'building_baseline',
        cyclesLeft: 3 - n,
      });
    }
    expect(closed([e(NOV.start, 500, 'food')]).status).toBe('ready');
  });
});

describe('report card: when the first grade comes (CL 32; owner 2026-12-10)', () => {
  // Salary days are counted after tracker setup: the setup day is never salary day 1, even when it
  // is a salary day. On each salary day the read grades the cycle that just closed against the full
  // cycles before it; a short first cycle (joined mid-cycle) isn't a full cycle (PQ-45).
  const readsFrom = (setupOn: string, salaryDay: number, salaryDays: number) => {
    const full: PastCycle[] = [];
    const statuses: string[] = [];
    let s = cycleOf(d(setupOn), salaryDay).nextSalary;
    for (let n = 1; n <= salaryDays; n++) {
      const closedCycle = cycleOf(addDays(s, -1), salaryDay);
      const expenses = [e(closedCycle.start, 1_000, 'food')];
      statuses.push(
        reportCard({ cycle: closedCycle, asOf: closedCycle.end, expenses, previous: full }).status,
      );
      if (closedCycle.start >= setupOn) full.push({ start: closedCycle.start, expenses });
      s = cycleOf(s, salaryDay).nextSalary;
    }
    return statuses;
  };
  const baseline = 'building_baseline';

  it('GR-1, setup on a salary day: salary days 1–3 build the baseline; the 4th has the first grade', () => {
    expect(readsFrom('2026-12-01', 1, 4)).toEqual([baseline, baseline, baseline, 'ready']);
    expect(readsFrom('2027-01-31', 31, 4)).toEqual([baseline, baseline, baseline, 'ready']);
  });

  it('GR-1a, joined mid-cycle: salary days 1–4 build the baseline; the 5th has the first grade', () => {
    expect(readsFrom('2026-11-15', 1, 5)).toEqual([
      baseline,
      baseline,
      baseline,
      baseline,
      'ready',
    ]);
  });
});

describe('report card: category grades against the user’s own 3-cycle average (SH §12.8)', () => {
  it('A at or within +5%; B to +15%; C to +30%; D beyond (average ₹1,000)', () => {
    expect([0, 1_000, 1_050].map(gradeOf)).toEqual(['A', 'A', 'A']);
    expect([1_051, 1_150].map(gradeOf)).toEqual(['B', 'B']);
    expect([1_151, 1_300].map(gradeOf)).toEqual(['C', 'C']);
    expect(gradeOf(1_301)).toBe('D');
  });

  it('uses the last three cycles when more are given', () => {
    const r = closed([e(NOV.start, 1_050, 'food')], [past('2026-07-01', 100), ...PREV]);
    expect(r.status === 'ready' && r.categories[0]!.grade).toBe('A');
  });

  it('a category with no usual spend is not graded', () => {
    const r = closed([e(NOV.start, 1_000, 'food'), e(NOV.start, 400, 'fun')]);
    expect(r.status === 'ready' && r.categories.map((c) => c.category)).toEqual(['food']);
  });

  it('the same point is the same day of the cycle: day 10 counts, day 11 does not', () => {
    const p = past('2026-08-01', 0, [
      { on: 9, rs: 100, c: 'food' },
      { on: 10, rs: 200, c: 'food' },
    ]);
    expect(samePoint(p, NOV, d('2026-11-10')).map((x) => x.amount)).toEqual([R(0), R(100)]);
    expect(samePoint(p, NOV, NOV.end)).toHaveLength(3);
  });

  it('mid-cycle compares with earlier cycles at the same point, so rent on day 1 is fair', () => {
    const prev = ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) =>
      past(s, 1_000, [{ on: 20, rs: 1_000, c: 'food' }]),
    );
    const r = reportCard({
      cycle: NOV,
      asOf: d('2026-11-10'),
      expenses: [e(NOV.start, 1_000, 'food')],
      previous: prev,
    });
    expect(r).toMatchObject({ status: 'ready', soFar: true, overall: 'A' });
    const c = reportCard({
      cycle: NOV,
      asOf: NOV.end,
      expenses: [e(NOV.start, 3_000, 'food')],
      previous: prev,
    });
    expect(c).toMatchObject({ soFar: false, overall: 'D' });
  });
});

describe('report card: overall grade and "fix one thing"', () => {
  it('overall is weighted by spend share (A=4 … D=1) and mapped to the PROPOSED bands', () => {
    const prev = ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) =>
      past(s, 3_000, [{ on: 0, rs: 1_000, c: 'travel' }]),
    );
    const r = closed([e(NOV.start, 3_000, 'food'), e(NOV.start, 2_000, 'travel')], prev);
    // food A (4) × ₹3,000 + travel D (1) × ₹2,000 = 14,000 ÷ 5,000 = 2.8 → B
    expect(r).toMatchObject({ status: 'ready', overall: 'B', fixOne: 'travel' });
  });

  it('band edges (PROPOSED): A 3.75, A− 3.5, B+ 3.25, B 2.75, B− 2.5, C+ 2.25, C 1.75, else D', () => {
    expect(GRADE_CONFIG.overallBands.map((b) => b.letter)).toEqual([
      'A',
      'A-',
      'B+',
      'B',
      'B-',
      'C+',
      'C',
    ]);
    const at = (hundredths: number) => overallGrade([{ points: hundredths, weight: 100 }]);
    expect([375, 374, 350, 325, 324, 275, 250, 225, 175, 174].map((h) => at(h / 100))).toEqual([
      'A',
      'A-',
      'A-',
      'B+',
      'B',
      'B',
      'B-',
      'C+',
      'C',
      'D',
    ]);
  });

  it('fix one thing: the worst grade, ties broken by the largest spend; nothing when all are A', () => {
    const prev = ['2026-08-01', '2026-09-01', '2026-10-01'].map((s) =>
      past(s, 1_000, [
        { on: 0, rs: 1_000, c: 'travel' },
        { on: 0, rs: 1_000, c: 'fun' },
      ]),
    );
    const r = closed(
      [e(NOV.start, 1_000, 'food'), e(NOV.start, 1_400, 'travel'), e(NOV.start, 1_500, 'fun')],
      prev,
    );
    expect(r.status === 'ready' && r.fixOne).toBe('fun');
    const allA = closed([e(NOV.start, 1_000, 'food')]);
    expect(allA.status === 'ready' && allA.fixOne).toBeNull();
  });

  it('with no spend in graded categories the overall grade is A', () => {
    expect(closed([])).toMatchObject({ status: 'ready', overall: 'A', fixOne: null });
  });
});
