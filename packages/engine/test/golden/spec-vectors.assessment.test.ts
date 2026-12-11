/**
 * engine-spec §17 golden vectors, assessment side: §17.2–§17.7, §17.9 and §17.11, one `it` per vector
 * ID. Amounts in the spec are rupees; these tests convert with `rupees()`. Scores are internal values
 * and are read only from `internal`, to two decimals as the spec prints them.
 *
 * Where the spec records a WS1-vs-spec split (§20), this file asserts the WS1/Site value and names the
 * D-item: I11 → D-6, I12 → D-7, M-4 → D-8.
 *
 * Covered elsewhere with the same inputs and outputs (not repeated here):
 * - §17.1: all 16 workbook scenarios in allocation.golden.test.ts, data-driven from
 *   data/benchmarks/v1/scenario-tests.json. Every row of that file matches the §17.1 table (target,
 *   completion, EF, lifestyle, Roll, investment, Roll closing, deficit, excess).
 * - §17.3: rows 1–5 are §17.1 scenarios 1→2, 3/4, 5→6 and 8, 7, 12 (allocation.golden.test.ts, and
 *   allocation.test.ts "golden: PR-BRD §08 acceptance"). Row 6 is I6 and BR-7 here, row 7 is B-7
 *   here (plus the continuity property in benchmarks.test.ts), row 8 is I4 and I6 here.
 * - §17.4 plan §11: identity, binding reason, plan and milestone in assessment.golden.test.ts
 *   ("golden: master plan §11 parity example"); the I1 split of the same ₹23,500 is I1 here. This
 *   file adds the rest of the §17.4 table (all caps, base identity, bridge). PR-ID §5: identity,
 *   target, EF, Roll and next in assessment.golden.test.ts; this file adds lifestyle and investing.
 * - §17.5: the no-numeric-leak criterion is the compile-time guard in src/assessment/types.ts and the
 *   key scan in assessment.test.ts; "EF below 1× never above The Grinder" is §18 P-9 (a property).
 * - BR-1 and the plank table: assessment.golden.test.ts "golden: bridge story".
 * - BR-4 is I6 and BR-6 is I5: those tests carry both IDs.
 * - B-1: benchmarks.test.ts "master plan §11 example" (full reference object).
 * - B-12: benchmarks.test.ts, the it.each rows (25, Mumbai, ₹0) and (25, Mumbai, Not sure).
 * - M-1, M-2, M-3 are the milestones of I1, I4 and I9: those tests carry both IDs.
 *
 * Obstacle keys: the spec's §10 keys are the code's `ObstacleKey` names unchanged (`investing`,
 * `emergency`, …). Only the step for investing is named differently: step `investments`, obstacle
 * `investing`.
 */
import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/allocation';
import {
  ASSESSMENT_CONFIG_V1,
  assess,
  type Assessment,
  type CapKey,
  type IdentityKey,
  type ObstacleKey,
  type StepKey,
} from '../../src/assessment';
import { identityForScore } from '../../src/assessment/score';
import { benchmarkReference, resolveCity } from '../../src/benchmarks';
import { rupees } from '../../src/money';
import { answers, type SimpleQuiz } from '../helpers';

const run = (q: Partial<SimpleQuiz> = {}) => assess(answers(q));
const rs = (xs: readonly number[]) => xs.map(rupees);

// ---- §17.6 inputs (Mumbai unless noted; premium ₹0; extra income ₹0) ----
const I1: Partial<SimpleQuiz> = {
  age: 25,
  salary: 50_000,
  home: 14_000,
  daily: 6_000,
  family: 0,
  emi: 3_500,
  life: 4_000,
  self: 'yes',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 0,
  inv: 0,
};
const I2: Partial<SimpleQuiz> = {
  age: 22,
  salary: 30_000,
  home: 15_000,
  daily: 9_000,
  family: 3_000,
  emi: 3_000,
  life: 0,
  self: 'no',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 0,
  inv: 0,
};
const I3: Partial<SimpleQuiz> = {
  age: 25,
  salary: 20_000,
  home: 14_000,
  daily: 8_000,
  family: 0,
  emi: 0,
  life: 0,
  self: 'yes',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 0,
  inv: 0,
};
const I4: Partial<SimpleQuiz> = {
  age: 30,
  salary: 1_00_000,
  home: 20_000,
  daily: 12_000,
  family: 5_000,
  emi: 3_000,
  life: 8_000,
  self: 'yes',
  fam: 'yes',
  term: 'yes',
  premium: 0,
  ef: 4_00_000,
  inv: 30_000,
};
const I5: Partial<SimpleQuiz> = { ...I4, ef: 6_00_000 };
const I6: Partial<SimpleQuiz> = { ...I5, term: 'unknown' };
const I7: Partial<SimpleQuiz> = {
  age: 28,
  salary: 30_000,
  home: 20_000,
  daily: 10_000,
  family: 0,
  emi: 5_000,
  life: 0,
  self: 'yes',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 0,
  inv: 0,
};
const I8: Partial<SimpleQuiz> = { ...I5, city: 'Pune' };
const I9: Partial<SimpleQuiz> = {
  age: 27,
  salary: 60_000,
  home: 18_000,
  daily: 8_000,
  family: 2_000,
  emi: 0,
  life: 5_000,
  self: 'yes',
  fam: 'na',
  term: 'na',
  premium: 0,
  ef: 1_20_000,
  inv: 10_000,
};
const I10: Partial<SimpleQuiz> = { ...I9, self: 'no' };
const I11: Partial<SimpleQuiz> = { ...I1, salary: null };
const I12: Partial<SimpleQuiz> = { ...I5, age: 64 };

interface Row {
  score: string;
  caps: CapKey[];
  identity: IdentityKey;
  provisional: boolean;
  /** [key, confirm, amount in rupees or null], in the engine's order. */
  steps: [StepKey, boolean, number | null][];
  obstacle: ObstacleKey | null;
  /** Essentials / Emergency / Lifestyle / Roll / Investing / Deficit, in rupees. */
  plan?: [number, number, number, number, number, number];
  /** Mumbai reference essentials (rupees) and whether it was extrapolated; null when none. */
  reference?: { essentials: number | null; extrapolated: boolean };
}

function check(a: Assessment, row: Row) {
  expect(a.internal.score.toFixed(2)).toBe(row.score);
  expect(a.internal.caps.map((c) => c.cap)).toEqual(row.caps);
  expect(a.result.identity).toBe(row.identity);
  expect(a.result.provisional).toBe(row.provisional);
  expect(a.result.steps.map((s) => [s.key, s.confirm, s.amount])).toEqual(
    row.steps.map(([k, c, x]) => [k, c, x === null ? null : rupees(x)]),
  );
  expect(a.result.bridge).toEqual({ stage: row.identity, obstacle: row.obstacle });
  if (row.plan) {
    const p = a.result.plan;
    expect([p.essentials, p.emergency, p.lifestyle, p.roll, p.investment, p.deficit]).toEqual(
      rs(row.plan),
    );
  }
  if (row.reference) {
    const r = a.internal.reference;
    expect(r.essentials).toBe(
      row.reference.essentials === null ? null : rupees(row.reference.essentials),
    );
    expect(r.extrapolated).toBe(row.reference.extrapolated);
  }
}

const NONE = { amount: null, monthly: null, etaMonths: null };

describe('§17.2 rounding', () => {
  const plan = (s: number) =>
    allocate({
      salary: rupees(s),
      mandatory: rupees(20_000),
      emergencyOpening: rupees(0),
      rollOpening: rupees(0),
    });

  it('§17.2 row 1: S 33,333.33, M 20,000 → 5,000.00 / 3,333.33 / 1,666.67 / 3,333.33', () => {
    const p = plan(33_333.33);
    expect([p.emergency, p.lifestyle, p.roll, p.investment]).toEqual(
      rs([5_000, 3_333.33, 1_666.67, 3_333.33]),
    );
    expect(p.emergency + p.lifestyle + p.roll + p.investment).toBe(rupees(13_333.33));
  });

  it('§17.2 row 2: S 33,333.00, M 20,000 → 4,999.95 / 3,333.30 / 1,666.65 / 3,333.10', () => {
    const p = plan(33_333);
    expect([p.emergency, p.lifestyle, p.roll, p.investment]).toEqual(
      rs([4_999.95, 3_333.3, 1_666.65, 3_333.1]),
    );
  });
});

describe('§17.4 plan §11 parity', () => {
  it('§17.4 plan §11: caps ef1, ef3, ef6 on a base of The Strategist; bridge grinder + emergency', () => {
    // The input of assessment.golden.test.ts (₹23,500 essentials, lifestyle ₹5,000): §17.4 says any
    // lifestyle up to the plan's ₹5,000 gives the same result.
    const a = run();
    expect(a.internal.caps.map((c) => c.cap)).toEqual(['ef1', 'ef3', 'ef6']);
    expect(a.internal.baseIdentity).toBe('strategist');
    expect(a.result.bridge).toEqual({ stage: 'grinder', obstacle: 'emergency' });
  });

  it('§17.4 PR-ID §5: lifestyle ₹5,000 and investing ₹10,000', () => {
    const a = run({
      home: 15_000,
      daily: 6_000,
      family: 2_500,
      life: 0,
      premium: 1_500,
      ef: 0,
      inv: 0,
    });
    expect(a.result.plan.lifestyle).toBe(rupees(5_000));
    expect(a.result.plan.investment).toBe(rupees(10_000));
  });
});

describe('§17.5 PR-ID §6 acceptance criteria', () => {
  it('§17.5 bands: 20 → Rookie; 20.01 → Grinder; 40 → Grinder; 60 → Strategist; 80 → Money Master; 80.01 → High Roller', () => {
    const at = (x: number) => identityForScore(x, ASSESSMENT_CONFIG_V1);
    expect([20, 20.01, 40, 60, 80, 80.01].map(at)).toEqual([
      'rookie',
      'grinder',
      'grinder',
      'strategist',
      'money_master',
      'high_roller',
    ]);
  });

  it('§17.5 allocation unchanged by identity: every §17.6 plan equals allocate() on the same inputs', () => {
    for (const [id, q] of Object.entries({ I1, I2, I3, I4, I5, I6, I7, I8, I9, I10, I12 })) {
      const M = q.home! + q.daily! + q.family! + q.emi! + q.premium!;
      const want = allocate({
        salary: rupees(q.salary!),
        mandatory: rupees(M),
        emergencyOpening: rupees(q.ef!),
        rollOpening: rupees(0),
      });
      const p = run(q).result.plan;
      expect(
        [p.emergency, p.lifestyle, p.roll, p.investment, p.deficit, p.emergencyTarget],
        id,
      ).toEqual([
        want.emergency,
        want.lifestyle,
        want.roll,
        want.investment,
        want.deficit,
        want.emergencyTarget,
      ]);
    }
  });
});

describe('§17.6 identity vectors (site)', () => {
  it('I1 (and M-1): The Grinder; ₹50,000 → The Strategist in 7 months; obstacle emergency', () => {
    const a = run(I1);
    check(a, {
      score: '50.00',
      caps: ['ef1', 'ef3', 'ef6'],
      identity: 'grinder',
      provisional: false,
      steps: [
        ['emergency', false, 3_00_000],
        ['investments', false, 11_500],
      ],
      obstacle: 'emergency',
      plan: [23_500, 7_500, 5_000, 2_500, 11_500, 0],
      reference: { essentials: 29_900, extrapolated: false },
    });
    // M-1: ₹50,000 → The Strategist, 7 months (50,000 ÷ 7,500 = 6.7 → 7).
    expect(a.result.next).toEqual({
      next: 'strategist',
      kind: 'clear_caps',
      actions: [
        {
          cap: 'ef1',
          confirm: false,
          amount: rupees(50_000),
          monthly: rupees(7_500),
          etaMonths: 7,
        },
      ],
      step: null,
      keepInvesting: null,
    });
  });

  it('I2: The Rookie; free ₹13,500 a month → The Grinder; obstacle essentials', () => {
    const a = run(I2);
    check(a, {
      score: '15.38',
      caps: ['self_health', 'ef1', 'ef3', 'ef6'],
      identity: 'rookie',
      provisional: false,
      steps: [
        ['essentials', false, 13_500],
        ['health', false, null],
        ['emergency', false, 1_80_000],
      ],
      obstacle: 'essentials',
      plan: [30_000, 0, 0, 0, 0, 0],
      reference: { essentials: 16_500, extrapolated: false },
    });
    expect(a.result.next).toEqual({
      next: 'grinder',
      kind: 'improve',
      actions: [],
      step: 'essentials',
      keepInvesting: null,
    });
  });

  it('I3: The Rookie; cut home, daily and family costs by ₹2,000 → The Grinder; obstacle deficit', () => {
    const a = run(I3);
    check(a, {
      score: '23.08',
      caps: ['basic_living', 'overspend', 'ef1', 'ef3', 'ef6'],
      identity: 'rookie',
      provisional: false,
      steps: [
        ['deficit', false, 2_000],
        ['emergency', false, 1_20_000],
      ],
      obstacle: 'deficit',
      plan: [22_000, 0, 0, 0, 0, 2_000],
      reference: { essentials: 28_350, extrapolated: true },
    });
    expect(a.result.next).toEqual({
      next: 'grinder',
      kind: 'clear_caps',
      actions: [{ cap: 'basic_living', confirm: false, ...NONE, amount: rupees(2_000) }],
      step: null,
      keepInvesting: null,
    });
  });

  it('I4 (and M-2): score 91.67 capped by ef6 at The Money Master; ₹6,00,000 → The High Roller in 14 months', () => {
    const a = run(I4);
    check(a, {
      score: '91.67',
      caps: ['ef6'],
      identity: 'money_master',
      provisional: false,
      steps: [['emergency', false, 2_00_000]],
      obstacle: 'emergency',
      plan: [40_000, 15_000, 10_000, 5_000, 30_000, 0],
      reference: { essentials: 49_825, extrapolated: false },
    });
    // M-2: ₹6,00,000 → The High Roller, 14 months (2,00,000 ÷ 15,000 = 13.3 → 14).
    expect(a.result.next).toEqual({
      next: 'high_roller',
      kind: 'clear_caps',
      actions: [
        {
          cap: 'ef6',
          confirm: false,
          amount: rupees(6_00_000),
          monthly: rupees(15_000),
          etaMonths: 14,
        },
      ],
      step: null,
      keepInvesting: null,
    });
  });

  it('I5 (and BR-6): The High Roller, no caps; stay, keep investing ₹40,000; no obstacle', () => {
    const a = run(I5);
    check(a, {
      score: '96.25',
      caps: [],
      identity: 'high_roller',
      provisional: false,
      steps: [['investments', false, 10_000]],
      obstacle: null,
      plan: [40_000, 0, 10_000, 10_000, 40_000, 0],
    });
    expect(a.result.next).toEqual({
      next: null,
      kind: 'stay',
      actions: [],
      step: null,
      keepInvesting: rupees(40_000),
    });
  });

  it('I6 (and BR-4): term Not sure → score 86.25 capped at The Strategist, provisional; obstacle investing', () => {
    const a = run(I6);
    check(a, {
      score: '86.25',
      caps: ['term'],
      identity: 'strategist',
      provisional: true,
      steps: [
        ['term', true, null],
        ['investments', false, 10_000],
      ],
      // BR-4: "Not sure" never triggers the `term` obstacle, so investing shows.
      obstacle: 'investing',
      plan: [40_000, 0, 10_000, 10_000, 40_000, 0],
    });
    // §17.5: the explanation and the milestone both confirm term.
    expect(a.result.reasons).toEqual([{ cap: 'term', confirm: true }]);
    expect(a.result.next).toEqual({
      next: 'money_master',
      kind: 'clear_caps',
      actions: [{ cap: 'term', confirm: true, ...NONE }],
      step: null,
      keepInvesting: null,
    });
  });

  it('I7: The Grinder; trim ₹5,000 and build ₹30,000 → The Strategist; obstacle deficit', () => {
    const a = run(I7);
    check(a, {
      score: '23.08',
      caps: ['overspend', 'ef1', 'ef3', 'ef6'],
      identity: 'grinder',
      provisional: false,
      steps: [
        ['deficit', false, 5_000],
        ['emergency', false, 1_80_000],
      ],
      obstacle: 'deficit',
      plan: [35_000, 0, 0, 0, 0, 5_000],
      reference: { essentials: 38_400, extrapolated: true },
    });
    // No ETA: the plan has nothing for the emergency fund while in deficit.
    expect(a.result.next).toEqual({
      next: 'strategist',
      kind: 'clear_caps',
      actions: [
        { cap: 'overspend', confirm: false, ...NONE, amount: rupees(5_000) },
        {
          cap: 'ef1',
          confirm: false,
          amount: rupees(30_000),
          monthly: rupees(0),
          etaMonths: null,
        },
      ],
      step: null,
      keepInvesting: null,
    });
  });

  it('I8: Pune, as I5 → score 95.00, The High Roller; no reference; stay', () => {
    const a = run(I8);
    check(a, {
      score: '95.00',
      caps: [],
      identity: 'high_roller',
      provisional: false,
      steps: [['investments', false, 10_000]],
      obstacle: null,
      plan: [40_000, 0, 10_000, 10_000, 40_000, 0],
      reference: { essentials: null, extrapolated: false },
    });
    expect(a.result.next.kind).toBe('stay');
    expect(a.result.next.next).toBeNull();
  });

  it('I9 (and M-3): The Strategist; ₹1,80,000 → The Money Master in 7 months; obstacle emergency', () => {
    const a = run(I9);
    check(a, {
      score: '73.81',
      caps: ['ef3', 'ef6'],
      identity: 'strategist',
      provisional: false,
      steps: [
        ['emergency', false, 2_40_000],
        ['investments', false, 4_000],
      ],
      obstacle: 'emergency',
      plan: [28_000, 9_000, 6_000, 3_000, 14_000, 0],
      reference: { essentials: 33_000, extrapolated: false },
    });
    // M-3: ₹1,80,000 → The Money Master, 7 months (60,000 ÷ 9,000 = 6.7 → 7).
    expect(a.result.next).toEqual({
      next: 'money_master',
      kind: 'clear_caps',
      actions: [
        {
          cap: 'ef3',
          confirm: false,
          amount: rupees(1_80_000),
          monthly: rupees(9_000),
          etaMonths: 7,
        },
      ],
      step: null,
      keepInvesting: null,
    });
  });

  it('I10: own health No → score 61.31 capped at The Grinder; own health cover → The Strategist; obstacle health', () => {
    const a = run(I10);
    check(a, {
      score: '61.31',
      caps: ['self_health', 'ef3', 'ef6'],
      identity: 'grinder',
      provisional: false,
      steps: [
        ['health', false, null],
        ['emergency', false, 2_40_000],
        ['investments', false, 4_000],
      ],
      obstacle: 'health',
      plan: [28_000, 9_000, 6_000, 3_000, 14_000, 0],
    });
    // §17.5: the explanation and the milestone both ask for own health cover.
    expect(a.result.reasons).toEqual([{ cap: 'self_health', confirm: false }]);
    expect(a.result.next).toEqual({
      next: 'strategist',
      kind: 'clear_caps',
      actions: [{ cap: 'self_health', confirm: false, ...NONE }],
      step: null,
      keepInvesting: null,
    });
  });

  // §20 D-6 (change request, owner): this spec's reading makes I11 unassessable, with no identity and
  // the no-quiz bridge (`no_quiz` + `unplanned`). WS1 keeps the Site result asserted here (WS1-11).
  it('I11: salary Not sure → The Rookie, provisional, cap no_income; add your salary → The Grinder; bridge rookie + unplanned (WS1/Site; D-6)', () => {
    const a = run(I11);
    check(a, {
      score: '100.00',
      caps: ['no_income'],
      identity: 'rookie',
      provisional: true,
      steps: [],
      obstacle: 'unplanned',
      reference: { essentials: null, extrapolated: false },
    });
    expect(a.result.next).toEqual({
      next: 'grinder',
      kind: 'clear_caps',
      actions: [{ cap: 'no_income', confirm: true, ...NONE }],
      step: null,
      keepInvesting: null,
    });
  });

  // §20 D-7 (change request, business Q9): this spec's reading keeps `age_unsupported` as a benchmark
  // flag only, so I12 would not be provisional. WS1 keeps the Site result asserted here (WS1-12).
  it('I12: age 64, as I5 → score 95.00, The High Roller, provisional with age_unsupported (WS1/Site; D-7)', () => {
    const a = run(I12);
    check(a, {
      score: '95.00',
      caps: [],
      identity: 'high_roller',
      provisional: true,
      steps: [['investments', false, 10_000]],
      obstacle: null,
      plan: [40_000, 0, 10_000, 10_000, 40_000, 0],
      reference: { essentials: null, extrapolated: false },
    });
    expect(a.result.flags).toContain('age_unsupported');
    expect(a.result.next.kind).toBe('stay');
    expect(a.result.next.next).toBeNull();
  });
});

describe('§17.7 bridge vectors', () => {
  const BR2: Partial<SimpleQuiz> = {
    age: 25,
    salary: 50_000,
    home: 5_000,
    daily: 5_000,
    family: 0,
    emi: 15_000,
    life: 5_000,
    self: 'yes',
    fam: 'na',
    term: 'na',
    premium: 0,
    ef: 0,
    inv: 0,
  };

  it('BR-2: EMIs exactly 30% of salary are not high debt → grinder + emergency', () => {
    expect(run(BR2).result.bridge).toEqual({ stage: 'grinder', obstacle: 'emergency' });
  });

  it('BR-3: BR-2 with EMIs ₹15,001 → grinder + debt', () => {
    expect(run({ ...BR2, emi: 15_001 }).result.bridge).toEqual({
      stage: 'grinder',
      obstacle: 'debt',
    });
  });

  it('BR-5: I1 with the emergency fund Not sure → grinder + investing (an unknown fund never triggers emergency)', () => {
    expect(run({ ...I1, ef: null }).result.bridge).toEqual({
      stage: 'grinder',
      obstacle: 'investing',
    });
  });

  it('BR-7: I1 with family expense ₹5,000 and family health N/A → grinder + emergency; check_dependents', () => {
    const a = run({ ...I1, family: 5_000, fam: 'na' });
    expect(a.result.bridge).toEqual({ stage: 'grinder', obstacle: 'emergency' });
    expect(a.result.flags).toContain('check_dependents');
  });
});

describe('§17.9 benchmarks', () => {
  const ref = (age: number, city: string, salary: number | null) =>
    benchmarkReference({ age, city, salary: salary === null ? null : rupees(salary) });
  const MUMBAI_25 = rs([45_000, 60_000, 80_000]);

  it('B-2: Mumbai, 25, ₹45,000 → Affordable (S = A); ₹28,350; no flag', () => {
    expect(ref(25, 'Mumbai', 45_000)).toEqual({
      band: 'affordable',
      anchors: MUMBAI_25,
      essentials: rupees(28_350),
      extrapolated: false,
      flags: [],
    });
  });

  it('B-3: Mumbai, 25, ₹30,000 → Below Affordable; ₹28,350; reference_extrapolated', () => {
    expect(ref(25, 'Mumbai', 30_000)).toEqual({
      band: 'below_affordable',
      anchors: MUMBAI_25,
      essentials: rupees(28_350),
      extrapolated: true,
      flags: ['reference_extrapolated'],
    });
  });

  it('B-4: Mumbai, 25, ₹1,00,000 → Premium; ₹37,600; reference_extrapolated', () => {
    expect(ref(25, 'Mumbai', 1_00_000)).toEqual({
      band: 'premium',
      anchors: MUMBAI_25,
      essentials: rupees(37_600),
      extrapolated: true,
      flags: ['reference_extrapolated'],
    });
  });

  it('B-5: Mumbai, 30, ₹1,00,000 → Comfortable; ₹49,825', () => {
    const r = ref(30, 'Mumbai', 1_00_000);
    expect(r.band).toBe('comfortable');
    expect(r.essentials).toBe(rupees(49_825));
    expect(r.flags).toEqual([]);
  });

  it('B-6: Mumbai, 22, ₹42,000 → Comfortable; ₹21,000', () => {
    const r = ref(22, 'Mumbai', 42_000);
    expect(r.band).toBe('comfortable');
    expect(r.essentials).toBe(rupees(21_000));
    expect(r.flags).toEqual([]);
  });

  it('B-7: Mumbai, 25, ₹59,999.99 and ₹60,000.01 → both ₹33,000.00 (continuity at the anchor)', () => {
    expect(ref(25, 'Mumbai', 59_999.99).essentials).toBe(rupees(33_000));
    expect(ref(25, 'Mumbai', 60_000.01).essentials).toBe(rupees(33_000));
  });

  it('B-8: Kolkata, 25, ₹31,500 → Below Affordable (anchor ₹32,000, exact formula)', () => {
    const r = ref(25, 'Kolkata', 31_500);
    expect(r.anchors?.[0]).toBe(rupees(32_000));
    expect(r.band).toBe('below_affordable');
  });

  it('B-9: Pune, 30, ₹1,00,000 → Premium (51,000 / 72,000 / 98,000); no reference; expense_benchmark_unavailable', () => {
    expect(ref(30, 'Pune', 1_00_000)).toEqual({
      band: 'premium',
      anchors: rs([51_000, 72_000, 98_000]),
      essentials: null,
      extrapolated: false,
      flags: ['expense_benchmark_unavailable'],
    });
  });

  it('B-10: age 64 and age 17.9 (floors to 17) → age_unsupported', () => {
    expect(ref(64, 'Mumbai', 50_000).flags).toEqual(['age_unsupported']);
    expect(ref(17.9, 'Mumbai', 50_000).flags).toEqual(['age_unsupported']);
  });

  it('B-11: "bangalore" → Bengaluru; "Other city" → city_unsupported', () => {
    expect(resolveCity('bangalore')).toBe('Bengaluru');
    expect(ref(25, 'Other city', 50_000).flags).toEqual(['city_unsupported']);
  });
});

describe('§17.11 milestones', () => {
  // M-4 is the vector for §20 D-8 (change request, owner). WS1 and Site promise The Money Master at
  // 3 × S = ₹1,71,000 in ceil(57,000 ÷ 8,550) = 7 months. This spec's reading (§8.6) is the smallest
  // fund that actually reaches The Money Master: ₹2,24,393, 13 months. WS1/Site asserted here.
  const M4: Partial<SimpleQuiz> = {
    age: 29,
    city: 'Pune',
    salary: 57_000,
    home: 11_500,
    daily: 3_000,
    family: 5_000,
    emi: 7_000,
    life: 7_500,
    self: 'yes',
    fam: 'no',
    term: 'yes',
    premium: 0,
    ef: 1_14_000,
    inv: 5_000,
  };

  it('M-1 and M-3: reaching the milestone fund reaches the next identity (55.21, 79.02)', () => {
    const m1 = run({ ...I1, ef: 50_000 });
    expect([m1.internal.score.toFixed(2), m1.result.identity]).toEqual(['55.21', 'strategist']);
    const m3 = run({ ...I9, ef: 1_80_000 });
    expect([m3.internal.score.toFixed(2), m3.result.identity]).toEqual(['79.02', 'money_master']);
  });

  it('M-4: The Strategist; ₹1,71,000 → The Money Master in 7 months (WS1/Site; D-8)', () => {
    const a = run(M4);
    expect(a.result.identity).toBe('strategist');
    expect(a.result.next).toEqual({
      next: 'money_master',
      kind: 'clear_caps',
      actions: [
        {
          cap: 'ef3',
          confirm: false,
          amount: rupees(1_71_000),
          monthly: rupees(8_550),
          etaMonths: 7,
        },
      ],
      step: null,
      keepInvesting: null,
    });
  });

  it('M-4: with ₹1,71,000 the result is still The Strategist, score 54.80 (the D-8 gap)', () => {
    const a = run({ ...M4, ef: 1_71_000 });
    expect(a.internal.score.toFixed(2)).toBe('54.80');
    expect(a.result.identity).toBe('strategist');
  });
});
