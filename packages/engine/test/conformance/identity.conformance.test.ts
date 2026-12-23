/**
 * Lane R conformance: identity caps, provisional results and classification on the unrounded score.
 * Each test names the engine-spec rule it proves (docs/qa/conformance/engine.md maps them).
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assess, ASSESSMENT_CONFIG_V1 } from '../../src/assessment';
import { identityForScore } from '../../src/assessment/score';
import { levelOf } from '../../src/assessment/config';
import { answers, type Ins, type SimpleQuiz } from '../helpers';

/** A High Roller with no caps: every cap test flips exactly one input from here. */
const STRONG: Partial<SimpleQuiz> = {
  age: 30,
  city: 'Mumbai',
  salary: 1_00_000,
  home: 20_000,
  daily: 8_000,
  family: 0,
  emi: 0,
  life: 5_000,
  self: 'yes',
  fam: 'yes',
  term: 'yes',
  premium: 2_000,
  ef: 6_00_000,
  inv: 40_000,
};
const run = (q: Partial<SimpleQuiz> = {}) => assess(answers({ ...STRONG, ...q }));
const capsOf = (q: Partial<SimpleQuiz>) => run(q).internal.caps.map((c) => c.cap);

describe('engine-spec §8.2: each cap on its own sets its maximum identity', () => {
  it('baseline: the strong profile is The High Roller, no caps, not provisional', () => {
    const r = run();
    expect(r.result.identity).toBe('high_roller');
    expect(r.internal.caps).toEqual([]);
    expect(r.result.provisional).toBe(false);
  });

  const single: [string, Partial<SimpleQuiz>, string, string, boolean][] = [
    // [name, change, cap, at most, confirm]
    ['no_income: salary unknown', { salary: null }, 'no_income', 'rookie', true],
    ['no_income: salary ₹0', { salary: 0 }, 'no_income', 'rookie', false],
    [
      'basic_living: home + daily + family > S',
      { home: 60_000, daily: 30_000, family: 20_000 },
      'basic_living',
      'rookie',
      false,
    ],
    ['overspend: M + lifestyle > S', { life: 80_000 }, 'overspend', 'grinder', false],
    ['self_health: own cover No', { self: 'no' }, 'self_health', 'grinder', false],
    ['self_health: own cover Not sure', { self: 'unknown' }, 'self_health', 'grinder', true],
    ['ef1: E < 1 × S', { ef: 99_999 }, 'ef1', 'grinder', false],
    ['ef1: E unknown', { ef: null }, 'ef1', 'grinder', true],
    ['term: No', { term: 'no' }, 'term', 'strategist', false],
    ['term: Not sure', { term: 'unknown' }, 'term', 'strategist', true],
    ['ef3: 1S ≤ E < 3S', { ef: 2_99_999 }, 'ef3', 'strategist', false],
    ['ef6: 3S ≤ E < 6S', { ef: 5_99_999 }, 'ef6', 'money_master', false],
    ['family_health: No', { fam: 'no' }, 'family_health', 'money_master', false],
    ['family_health: Not sure', { fam: 'unknown' }, 'family_health', 'money_master', true],
    ['unconfirmed: investments unknown', { inv: null }, 'unconfirmed', 'money_master', true],
    ['unconfirmed: an expense unknown', { life: null }, 'unconfirmed', 'money_master', true],
  ];

  it.each(single)('%s', (_name, change, cap, max, confirm) => {
    const r = run(change);
    const c = r.internal.caps.find((x) => x.cap === cap);
    expect(c).toEqual({ cap, max, confirm });
    expect(levelOf(r.result.identity)).toBeLessThanOrEqual(levelOf(max as never));
  });

  it('term N/A and family N/A are not caps', () => {
    expect(capsOf({ term: 'na', fam: 'na' })).toEqual([]);
  });

  it('E exactly 1×, 3× and 6× S clears each EF cap (strict <, integer compare)', () => {
    expect(capsOf({ ef: 1_00_000 })).not.toContain('ef1');
    expect(capsOf({ ef: 3_00_000 })).not.toContain('ef3');
    expect(capsOf({ ef: 6_00_000 })).not.toContain('ef6');
  });

  it('an unknown expense fires overspend only when the known parts already exceed S', () => {
    expect(capsOf({ daily: null, life: 70_000 })).not.toContain('overspend'); // 20k + 2k + 70k ≤ 1L
    expect(capsOf({ daily: null, life: 80_000 })).toContain('overspend'); // 20k + 2k + 80k > 1L
  });

  it('§8.5: salary ₹0 reports only no_income, never basic_living as well', () => {
    expect(capsOf({ salary: 0 })).toContain('no_income');
    expect(capsOf({ salary: 0 })).not.toContain('basic_living');
  });
});

describe('engine-spec §8.2: the most restrictive cap wins (property)', () => {
  const ins = fc.constantFrom<Ins>('yes', 'no', 'unknown', 'na');
  const amt = (max: number) => fc.option(fc.integer({ min: 0, max }), { nil: null, freq: 6 });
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

  it('identity = min(band of the unrounded score, every cap that applies)', () => {
    fc.assert(
      fc.property(quiz, (q) => {
        const r = assess(answers(q));
        const base = identityForScore(r.internal.score, ASSESSMENT_CONFIG_V1);
        const want = Math.min(levelOf(base), ...r.internal.caps.map((c) => levelOf(c.max)));
        expect(levelOf(r.result.identity)).toBe(want);
        for (const c of r.internal.caps)
          expect(levelOf(r.result.identity)).toBeLessThanOrEqual(levelOf(c.max));
        // The reasons shown are exactly the caps at the final identity.
        expect(r.result.reasons.map((x) => x.cap)).toEqual(
          r.internal.caps.filter((c) => c.max === r.result.identity).map((c) => c.cap),
        );
      }),
      { numRuns: 400 },
    );
  });

  it('income alone never decides identity: city and age (the salary band) never change the caps', () => {
    fc.assert(
      fc.property(
        quiz,
        fc.constantFrom('Mumbai', 'Pune', 'Delhi', 'other'),
        fc.integer({ min: 18, max: 70 }),
        (q, city, age) => {
          const a = assess(answers({ ...q, city: 'Mumbai', age: 30 })).internal.caps;
          const b = assess(answers({ ...q, city, age })).internal.caps;
          expect(b).toEqual(a);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('a higher salary with no savings, cover or certainty is still capped', () => {
    const r = run({ salary: 10_00_000, ef: 0, self: 'no' });
    expect(levelOf(r.result.identity)).toBeLessThanOrEqual(levelOf('grinder'));
  });
});

describe('CLAUDE.md product rule 3 / engine-spec §7.3–7.5: classify on the unrounded score', () => {
  it('a real input scoring 60.001 is above the 60 floor (rounding would drop it a band)', () => {
    const r = assess(answers({ ef: 96_010, inv: 0, term: 'na', fam: 'na' }));
    expect(r.internal.score).toBeGreaterThan(60);
    expect(Math.round(r.internal.score)).toBe(60);
    expect(r.internal.baseIdentity).toBe('money_master');
  });

  it('a real input scoring 80.0001 reaches The High Roller band, then ef6 caps it', () => {
    const r = assess(answers({ ef: 1_61_740, inv: 5_000, term: 'yes', fam: 'yes' }));
    expect(r.internal.score).toBeGreaterThan(80);
    expect(r.internal.score).toBeLessThan(80.001);
    expect(r.internal.baseIdentity).toBe('high_roller');
    expect(r.result.identity).toBe('money_master');
  });

  it('floors are exclusive: exactly 20/40/60/80 stay in the lower band', () => {
    expect([20, 40, 60, 80].map((s) => identityForScore(s, ASSESSMENT_CONFIG_V1))).toEqual([
      'rookie',
      'grinder',
      'strategist',
      'money_master',
    ]);
    expect([20, 40, 60, 80].map((s) => identityForScore(s + 1e-9, ASSESSMENT_CONFIG_V1))).toEqual([
      'grinder',
      'strategist',
      'money_master',
      'high_roller',
    ]);
  });
});

describe('engine-spec §8.3: provisional', () => {
  const unknowns: [string, Partial<SimpleQuiz>][] = [
    ['salary', { salary: null }],
    ['home & bills', { home: null }],
    ['daily needs', { daily: null }],
    ['family', { family: null }],
    ['EMIs', { emi: null }],
    ['lifestyle', { life: null }],
    ['premium (with cover)', { premium: null }],
    ['own health', { self: 'unknown' }],
    ['family health', { fam: 'unknown' }],
    ['term', { term: 'unknown' }],
    ['emergency fund', { ef: null }],
    ['investments', { inv: null }],
  ];
  it.each(unknowns)('an unknown %s makes the result provisional', (_n, q) => {
    expect(run(q).result.provisional).toBe(true);
  });

  it('rule 2 (PROPOSED site): unsupported age or city, or salary ₹0, is provisional', () => {
    expect(run({ age: 64 }).result.provisional).toBe(true);
    expect(run({ city: 'other' }).result.provisional).toBe(true);
    expect(run({ salary: 0 }).result.provisional).toBe(true);
  });

  it('nothing unknown and supported: not provisional', () => {
    expect(run().result.provisional).toBe(false);
  });

  it('an unknown never adds or removes money: the plan equals the plan with that amount left out', () => {
    expect(run({ life: null }).result.plan).toEqual(run({ life: 0 }).result.plan);
    expect(run({ emi: null }).result.plan.essentials).toBe(run({ emi: 0 }).result.plan.essentials);
  });
});

describe('engine-spec §4.1 rule 2: the premium rule belongs to the caller (Site premiumOf is UI-side)', () => {
  // The site's engine (identity-engine.cjs) counts the premium it is given; levelquiz.js zeroes it
  // when no cover is Yes. The engine mirrors the site engine (parity tests), so callers must apply
  // the rule before calling assess(): apps/mobile toEngineAnswers does (docs/qa/conformance/engine.md).
  it('the engine counts the premium it is given, whatever the cover answers', () => {
    const noCover = { self: 'no', fam: 'no', term: 'no' } as const;
    expect(run({ ...noCover, premium: 2_000 }).result.plan.essentials).toBe(
      run({ ...noCover, premium: 0 }).result.plan.essentials + 2_000_00,
    );
  });
});
