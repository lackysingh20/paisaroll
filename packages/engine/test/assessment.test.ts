import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  ASSESSMENT_CONFIG_V1,
  NOT_APPLICABLE,
  assess,
  type AssessmentConfig,
  type QuizAnswers,
} from '../src/assessment';
import { rupees, type Paise } from '../src/money';
import { answers, BASE, type SimpleQuiz } from './helpers';

const run = (q: Partial<SimpleQuiz> = {}, opts = {}) => assess(answers(q), opts);

describe('unknown is never zero (product rule 2)', () => {
  it('an unknown fixed expense: provisional, flagged, cash flow 0 points with its weight kept', () => {
    const a = run({ home: null });
    expect(a.result.provisional).toBe(true);
    expect(a.result.flags).toContain('expenses_incomplete');
    expect(a.internal.components.cashflow).toEqual({ points: 0, weight: 25, status: 'unknown' });
    expect(a.internal.caps.map((c) => c.cap)).toContain('unconfirmed');
    expect(a.result.plan.essentials).toBe(rupees(8_500)); // known parts only
  });

  it('an unknown premium: provisional and flagged', () => {
    const a = run({ premium: null });
    expect(a.result.provisional).toBe(true);
    expect(a.result.flags).toEqual(['premium_unknown', 'check_dependents']);
    expect(a.internal.components.cashflow.status).toBe('unknown');
  });

  it('unknown lifestyle: 0 of 5 points, no lifestyle step or scene; cash flow still graded', () => {
    const a = run({ life: null, ef: 6_00_000, inv: 20_000 });
    expect(a.internal.components.lifestyle).toEqual({ points: 0, weight: 5, status: 'unknown' });
    expect(a.internal.components.cashflow.status).toBe('ok');
    expect(a.result.steps.some((s) => s.key === 'lifestyle')).toBe(false);
    expect(a.result.bridge.obstacle).not.toBe('lifestyle');
    expect(a.result.flags).toContain('expenses_incomplete');
  });

  it('unknown emergency fund and investments: 0 points, weight kept, follow-up steps', () => {
    const a = run({ ef: null, inv: null });
    expect(a.internal.components.emergency).toEqual({ points: 0, weight: 25, status: 'unknown' });
    expect(a.internal.components.investments).toEqual({ points: 0, weight: 15, status: 'unknown' });
    expect(a.result.steps.filter((s) => s.confirm).map((s) => s.key)).toEqual([
      'emergency',
      'investments',
    ]);
    expect(a.result.reasons).toEqual([{ cap: 'ef1', confirm: true }]);
    expect(a.result.next.actions[0]).toEqual({
      cap: 'ef1',
      confirm: true,
      amount: null,
      monthly: null,
      etaMonths: null,
    });
  });

  it('unknown salary: no plan, The Rookie, asks for the salary', () => {
    const a = run({ salary: null });
    expect(a.result.identity).toBe('rookie');
    expect(a.result.provisional).toBe(true);
    expect(a.result.flags).toEqual(['salary_unknown', 'check_dependents']);
    expect(a.result.reasons).toEqual([{ cap: 'no_income', confirm: true }]);
    expect(a.result.plan.investment).toBe(0);
    expect(a.result.steps).toEqual([]);
    expect(a.result.bridge.obstacle).toBe('unplanned');
  });

  it('zero salary: insufficient income, not a confirmation question', () => {
    const a = run({ salary: 0 });
    expect(a.result.flags).toEqual(['insufficient_income', 'check_dependents']);
    expect(a.result.reasons).toEqual([{ cap: 'no_income', confirm: false }]);
    expect(a.internal.components.cashflow.status).toBe('unassessable');
  });

  it('own health "N/A" is read as unknown: own cover always applies', () => {
    const a = run({ self: 'na' });
    expect(a.result.provisional).toBe(true);
    expect(a.result.reasons).toEqual([
      { cap: 'self_health', confirm: true },
      { cap: 'ef1', confirm: false },
    ]);
  });

  it('a not-applicable amount is a confirmed ₹0 (no loan → no EMI)', () => {
    const q: QuizAnswers = answers({ emi: 0 });
    const na: QuizAnswers = { ...q, expenses: { ...q.expenses, emis: NOT_APPLICABLE } };
    expect(assess(na)).toEqual(assess(q));
    expect(assess(na).result.provisional).toBe(false);
  });

  it('unknown age or city: no invented benchmark, provisional', () => {
    expect(run({ age: null }).result.flags).toEqual(['age_unsupported', 'check_dependents']);
    expect(run({ city: null }).result.provisional).toBe(true);
  });
});

describe('score components (PR-BRD §06)', () => {
  // Mumbai, age 25, ₹60,000 is an anchor: reference essentials = 55% = ₹33,000.
  const cash = (M: number) =>
    run({ salary: 60_000, home: M, daily: 0, family: 0, life: 0 }).internal.components.cashflow
      .points;

  it.each([
    [33_000, 25],
    [33_000.01, 20],
    [36_300, 20],
    [36_300.01, 15],
    [41_250, 15],
    [41_250.01, 10],
    [49_500, 10],
    [49_500.01, 5],
  ])('cash flow: fixed costs ₹%d against a ₹33,000 reference → %d points', (M, pts) => {
    expect(cash(M)).toBe(pts);
  });

  it('cash flow: deficit scores 0; no expense benchmark outside Mumbai drops the weight', () => {
    expect(run({ home: 60_000 }).internal.components.cashflow).toEqual({
      points: 0,
      weight: 25,
      status: 'deficit',
    });
    expect(run({ city: 'Pune' }).internal.components.cashflow).toEqual({
      points: 0,
      weight: 0,
      status: 'unassessable',
    });
  });

  it('health: family N/A drops its 10; term N/A drops its 10', () => {
    expect(run().internal.components.health).toEqual({ points: 10, weight: 10, status: 'ok' });
    expect(run({ fam: 'yes' }).internal.components.health).toEqual({
      points: 20,
      weight: 20,
      status: 'ok',
    });
    expect(run().internal.components.term).toEqual({
      points: 0,
      weight: 0,
      status: 'not_applicable',
    });
    expect(run({ term: 'no' }).internal.components.term).toEqual({
      points: 0,
      weight: 10,
      status: 'ok',
    });
    expect(run({ term: 'unknown' }).internal.components.term.status).toBe('unknown');
  });

  it('emergency: 25 × balance / target, capped at 25', () => {
    expect(run({ ef: 1_50_000 }).internal.components.emergency.points).toBe(12.5);
    expect(run({ ef: 9_00_000 }).internal.components.emergency.points).toBe(25);
  });

  it('investments: unassessable without investment capacity; only salary-funded investing counts', () => {
    expect(run({ home: 45_000 }).internal.components.investments.status).toBe('unassessable');
    // Plan capacity ₹11,500; ₹20,000 invested, but only ₹26,500 − ₹5,000 lifestyle… is salary-funded.
    expect(run({ inv: 20_000 }).internal.components.investments.points).toBe(15);
    // Spending ₹45,000 of ₹50,000: at most ₹5,000 of investing can be salary-funded.
    const a = run({ life: 21_500, inv: 20_000 });
    expect(a.internal.components.investments.points).toBeCloseTo((15 * 5_000) / 11_500, 12);
  });

  it('lifestyle / Roll: 5 within budget, 3 through the Roll, 1 beyond it, 0 when spend exceeds salary', () => {
    const pts = (life: number, opts = {}) =>
      run({ life }, opts).internal.components.lifestyle.points;
    expect(pts(5_000)).toBe(5);
    expect(pts(7_500)).toBe(3); // ₹2,500 over, covered by the ₹2,500 Roll contribution
    expect(pts(7_500.01)).toBe(1);
    expect(pts(9_000, { rollOpening: rupees(5_000) })).toBe(3);
    expect(pts(30_000)).toBe(0);
  });

  it('a configuration with no applicable weight scores 0 rather than dividing by zero', () => {
    const zero: AssessmentConfig = {
      ...ASSESSMENT_CONFIG_V1,
      score: { ...ASSESSMENT_CONFIG_V1.score, healthSelfWeight: 0, healthFamilyWeight: 0 },
    };
    expect(assess(answers({ salary: 0, term: 'na' }), { config: zero }).internal.score).toBe(0);
  });
});

describe('steps, milestone and Roll details', () => {
  it('health step says whose cover is missing', () => {
    expect(run({ self: 'no' }).result.steps[0]).toMatchObject({ key: 'health', missing: 'self' });
    expect(run({ fam: 'no' }).result.steps[0]).toMatchObject({ key: 'health', missing: 'family' });
  });

  it('emergency and investment steps carry their amounts', () => {
    const [ef, inv] = run({ ef: 25_000, inv: 1_500 }).result.steps;
    expect(ef).toEqual({
      key: 'emergency',
      confirm: false,
      amount: rupees(2_75_000),
      target: rupees(3_00_000),
      monthly: rupees(7_500),
      monthsCoveredTenths: 5,
    });
    expect(inv).toEqual({
      key: 'investments',
      confirm: false,
      amount: rupees(10_000),
      capacity: rupees(11_500),
      current: rupees(1_500),
    });
  });

  it('an empty Roll with nothing to refill it suggests restarting the Roll', () => {
    const a = run(
      { salary: 30_000, home: 20_000, daily: 6_000, family: 2_000, life: 0, ef: 0 },
      { rollOpening: rupees(0) },
    );
    expect(a.result.steps.map((s) => s.key)).toEqual(['emergency', 'roll']);
    expect(a.result.steps[1]!.amount).toBe(rupees(1_500));
  });

  it('basic living and overspend milestones carry the gap to close', () => {
    expect(
      run({ home: 40_000, daily: 10_000, family: 5_000 }).result.next.actions[0],
    ).toMatchObject({
      cap: 'basic_living',
      amount: rupees(5_000),
    });
    expect(run({ life: 30_000, ef: 50_000 }).result.next.actions[0]).toMatchObject({
      cap: 'overspend',
      amount: rupees(3_500),
    });
  });

  it('no ETA when the plan has nothing for the emergency fund', () => {
    const a = run({ home: 40_000, daily: 10_000, family: 0, life: 0 });
    expect(a.result.next.actions.find((x) => x.cap === 'ef1')).toMatchObject({
      etaMonths: null,
      monthly: 0,
    });
  });

  it('a caller-supplied Roll spend reports closing Roll and excess (PR-BRD §04)', () => {
    const a = run({}, { rollOpening: rupees(1_000), rollSpend: rupees(5_000) });
    expect(a.result.plan.rollClosing).toBe(0);
    expect(a.result.plan.rollExcess).toBe(rupees(1_500));
  });

  it('a High Roller with no investment capacity has no investing target', () => {
    // Pune: no expense benchmark (cash flow unassessable). Fixed costs leave nothing to invest.
    const a = run({
      city: 'Pune',
      salary: 1_00_000,
      age: 32,
      home: 60_000,
      daily: 20_000,
      family: 0,
      life: 0,
      fam: 'yes',
      term: 'yes',
      ef: 6_00_000,
      inv: 0,
    });
    expect(a.result.identity).toBe('high_roller');
    expect(a.result.plan.investment).toBe(0);
    expect(a.result.next).toEqual({
      next: null,
      kind: 'stay',
      actions: [],
      step: null,
      keepInvesting: null,
    });
  });
});

describe('the public result never leaks the score (product rule 1)', () => {
  const FORBIDDEN =
    /^(score|scores|weight|weights|threshold|thresholds|points|level|rank|planks|anchors|components)$/i;
  const keysOf = (v: unknown, out: string[] = []): string[] => {
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        out.push(k);
        keysOf(x, out);
      }
    }
    return out;
  };

  it('no public key, at any depth, names a score, weight, threshold, level, rank or plank count', () => {
    const money = (max: number) => fc.option(fc.integer({ min: 0, max }), { nil: null });
    const ins = fc.constantFrom('yes', 'no', 'unknown', 'na') as fc.Arbitrary<SimpleQuiz['self']>;
    fc.assert(
      fc.property(
        fc.record({
          salary: money(3_00_000),
          home: money(80_000),
          life: money(40_000),
          self: ins,
          fam: ins,
          term: ins,
          ef: money(20_00_000),
          inv: money(1_00_000),
        }),
        (q) => {
          const r = run(q).result;
          expect(keysOf(r).filter((k) => FORBIDDEN.test(k))).toEqual([]);
          expect(JSON.stringify(r)).not.toMatch(/"(score|level)"/);
        },
      ),
    );
  });

  it('identity is a key, never a number', () => {
    const r = run().result;
    expect(typeof r.identity).toBe('string');
    expect(typeof r.bridge.stage).toBe('string');
  });
});

describe('amounts are never negative (property)', () => {
  it('every money field in the public plan and steps is ≥ 0', () => {
    fc.assert(
      fc.property(
        fc.record({
          salary: fc.integer({ min: 0, max: 5_00_000 }),
          home: fc.integer({ min: 0, max: 3_00_000 }),
          daily: fc.integer({ min: 0, max: 1_00_000 }),
          life: fc.integer({ min: 0, max: 1_00_000 }),
          ef: fc.integer({ min: 0, max: 50_00_000 }),
          inv: fc.integer({ min: 0, max: 2_00_000 }),
        }),
        (q) => {
          const r = run({ ...BASE, ...q }).result;
          const nums = [
            ...Object.values(r.plan).filter((v): v is Paise => typeof v === 'number'),
            ...r.steps.flatMap((s) => [s.amount ?? 0, s.target ?? 0, s.monthly ?? 0]),
            ...r.next.actions.flatMap((x) => [x.amount ?? 0, x.monthly ?? 0, x.etaMonths ?? 0]),
          ];
          for (const n of nums) expect(n).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });
});
