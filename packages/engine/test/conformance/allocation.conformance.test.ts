/**
 * Lane R conformance: engine-spec §18 properties for the plan that had no dedicated test
 * (P-3, P-4, P-8, P-11, P-12). P-1, P-2, P-5, P-6 live in allocation.test.ts; P-9 and P-10 in
 * identity.conformance.test.ts and assessment.test.ts.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { allocate } from '../../src/allocation';
import { BENCHMARKS_V1 } from '../../src/benchmarks';
import { assess } from '../../src/assessment';
import { paise } from '../../src/money';
import { answers, type Ins } from '../helpers';

const rules = BENCHMARKS_V1.rules;
const p = (max: number) => fc.integer({ min: 0, max }).map(paise);
const input = fc.record({
  salary: p(50_00_000_00),
  mandatory: p(50_00_000_00),
  emergencyOpening: p(5_00_00_000_00),
  rollOpening: p(50_00_000_00),
});

describe('engine-spec §18 allocation properties', () => {
  it('every line is an integer number of paise (money is integer paise)', () => {
    fc.assert(
      fc.property(input, (x) => {
        const a = allocate(x, rules);
        for (const k of [
          'emergency',
          'lifestyle',
          'roll',
          'investment',
          'deficit',
          'emergencyTarget',
          'rollCap',
        ] as const)
          expect(Number.isSafeInteger(a[k])).toBe(true);
      }),
    );
  });

  it('P-3: E ≥ 6S and S > 0 ⇒ emergency 0 and the Roll rate is 10%', () => {
    fc.assert(
      fc.property(input, (x) => {
        fc.pre(x.salary > 0 && x.emergencyOpening >= 6 * x.salary);
        const a = allocate(x, rules);
        expect(a.emergencyComplete).toBe(true);
        expect(a.emergency).toBe(0);
        // With room left (no mandatory, empty Roll) the Roll takes exactly 10% (half up).
        const free = allocate({ ...x, mandatory: paise(0), rollOpening: paise(0) }, rules);
        expect(free.roll).toBe(Math.floor((x.salary * 1000 + 5000) / 10_000));
      }),
    );
  });

  it('P-4: raising M never raises emergency, lifestyle, Roll or investment', () => {
    fc.assert(
      fc.property(input, p(10_00_000_00), (x, d) => {
        const a = allocate(x, rules);
        const b = allocate({ ...x, mandatory: paise(x.mandatory + d) }, rules);
        expect(b.emergency).toBeLessThanOrEqual(a.emergency);
        expect(b.lifestyle).toBeLessThanOrEqual(a.lifestyle);
        expect(b.roll).toBeLessThanOrEqual(a.roll);
        expect(b.investment).toBeLessThanOrEqual(a.investment);
      }),
    );
  });

  it('§4.2 priority: a later line is non-zero only when every earlier line is at its own limit', () => {
    fc.assert(
      fc.property(input, (x) => {
        const a = allocate(x, rules);
        const S = x.salary;
        const efCap = Math.min(
          Math.floor((S * 1500 + 5000) / 10_000),
          Math.max(0, a.emergencyTarget - x.emergencyOpening),
        );
        const lifeCap = Math.floor((S * 1000 + 5000) / 10_000);
        if (a.lifestyle > 0) expect(a.emergency).toBe(efCap);
        if (a.roll > 0) expect(a.lifestyle).toBe(lifeCap);
        if (a.investment > 0) expect(a.deficit).toBe(0);
      }),
    );
  });
});

describe('engine-spec §18 assessment properties', () => {
  const ins = fc.constantFrom<Ins>('yes', 'no', 'unknown', 'na');
  const amt = (max: number) => fc.option(fc.integer({ min: 0, max }), { nil: null, freq: 5 });
  const quiz = fc.record({
    salary: amt(3_00_000),
    home: amt(80_000),
    daily: amt(40_000),
    family: amt(30_000),
    emi: amt(60_000),
    life: amt(60_000),
    premium: amt(10_000),
    self: ins,
    fam: ins,
    term: ins,
    ef: amt(30_00_000),
    inv: amt(1_00_000),
  });

  it('P-8: 0 ≤ score ≤ 100 and the applicable weight is at least 10 whenever there is a salary', () => {
    fc.assert(
      fc.property(quiz, (q) => {
        const { internal } = assess(answers(q));
        expect(internal.score).toBeGreaterThanOrEqual(0);
        expect(internal.score).toBeLessThanOrEqual(100);
        const w = Object.values(internal.components).reduce((s, c) => s + c.weight, 0);
        expect(w).toBeGreaterThanOrEqual(10);
      }),
      { numRuns: 300 },
    );
  });

  it('P-11: any unknown input ⇒ provisional, and never The High Roller (P-9)', () => {
    fc.assert(
      fc.property(quiz, (q) => {
        const anyUnknown =
          [q.salary, q.home, q.daily, q.family, q.emi, q.life, q.ef, q.inv].includes(null) ||
          [q.self, q.fam, q.term].includes('unknown') ||
          q.self === 'na' ||
          (q.premium === null && [q.self, q.fam, q.term].includes('yes'));
        fc.pre(anyUnknown);
        const { result } = assess(answers(q));
        expect(result.provisional).toBe(true);
        expect(result.identity).not.toBe('high_roller');
      }),
      { numRuns: 300 },
    );
  });

  it('P-12: the same input gives a deep-equal output', () => {
    fc.assert(
      fc.property(quiz, (q) => {
        expect(assess(answers(q))).toEqual(assess(answers(q)));
      }),
      { numRuns: 100 },
    );
  });
});
