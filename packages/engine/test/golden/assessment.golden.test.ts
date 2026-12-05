import { describe, expect, it } from 'vitest';
import { ASSESSMENT_CONFIG_V1, NO_QUIZ_BRIDGE, assess } from '../../src/assessment';
import { identityForScore } from '../../src/assessment/score';
import { BRIDGE_PLANKS, BRIDGE_TOTAL_PLANKS } from '../../src/bridge-scene';
import { rupees } from '../../src/money';
import { answers, type SimpleQuiz } from '../helpers';

const run = (q: Partial<SimpleQuiz> = {}) => assess(answers(q));

// A strong profile: High Roller unless something below is changed.
const STRONG: Partial<SimpleQuiz> = {
  age: 32,
  salary: 1_00_000,
  home: 20_000,
  daily: 10_000,
  family: 5_000,
  emi: 0,
  life: 10_000,
  self: 'yes',
  fam: 'yes',
  term: 'yes',
  premium: 3_000,
  ef: 6_00_000,
  inv: 40_000,
};

describe('golden: master plan §11 parity example', () => {
  // Age 25, Mumbai, ₹50,000 salary, ₹23,500 essentials, health insured, no dependants, ₹0 EF, ₹0 investing.
  const a = run();

  it('is The Grinder, capped by an emergency fund below one month of salary', () => {
    expect(a.result.identity).toBe('grinder');
    expect(a.result.provisional).toBe(false);
    expect(a.result.reasons).toEqual([{ cap: 'ef1', confirm: false }]);
  });

  it('plan: Essentials 23,500 / Emergency 7,500 / Lifestyle 5,000 / Roll 2,500 / Investing 11,500', () => {
    const p = a.result.plan;
    expect([p.essentials, p.emergency, p.lifestyle, p.roll, p.investment]).toEqual(
      [23_500, 7_500, 5_000, 2_500, 11_500].map(rupees),
    );
  });

  it('next milestone: ₹50,000 emergency fund → The Strategist, about 7 months (50,000 ÷ 7,500 = 6.7)', () => {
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
});

describe('golden: PR-ID §5 example from the salary test', () => {
  // ₹50,000 salary; ₹25,000 reported expenses including the health premium; no EF, no investing.
  const a = run({
    home: 15_000,
    daily: 6_000,
    family: 2_500,
    life: 0,
    premium: 1_500,
    ef: 0,
    inv: 0,
  });

  it('is The Grinder, capped because the emergency fund is below one month of salary', () => {
    expect(a.result.identity).toBe('grinder');
    expect(a.result.reasons.map((r) => r.cap)).toEqual(['ef1']);
    expect(a.result.next.next).toBe('strategist');
  });

  it('surplus ₹25,000; EF target ₹3,00,000; contributions EF ₹7,500 and Roll ₹2,500', () => {
    const p = a.result.plan;
    expect(rupees(50_000) - p.essentials).toBe(rupees(25_000));
    expect(p.emergencyTarget).toBe(rupees(3_00_000));
    expect(p.emergency).toBe(rupees(7_500));
    expect(p.roll).toBe(rupees(2_500));
  });
});

describe('golden: identity criteria (PR-ID §3, §6)', () => {
  it('maps internal score bands to the five approved identities, on the unrounded score', () => {
    const at = (x: number) => identityForScore(x, ASSESSMENT_CONFIG_V1);
    expect([0, 20, 20.000001, 40, 40.5, 60, 60.1, 80, 80.0001, 100].map(at)).toEqual([
      'rookie',
      'rookie',
      'grinder',
      'grinder',
      'strategist',
      'strategist',
      'money_master',
      'money_master',
      'high_roller',
      'high_roller',
    ]);
  });

  it('the strong profile is The High Roller (no caps apply)', () => {
    const a = run(STRONG);
    expect(a.result.identity).toBe('high_roller');
    expect(a.internal.caps).toEqual([]);
    expect(a.result.next).toEqual({
      next: null,
      kind: 'stay',
      actions: [],
      step: null,
      keepInvesting: rupees(42_000),
    });
  });

  // One row per eligibility condition in PR-ID §3 (plus the site's unconfirmed cap, PROPOSED).
  it.each([
    ['no salary', { salary: 0 }, 'rookie', 'no_income'],
    [
      'unable to afford basic living',
      { home: 70_000, daily: 20_000, family: 15_000 },
      'rookie',
      'basic_living',
    ],
    ['spending exceeds income', { life: 70_000 }, 'grinder', 'overspend'],
    ['no self health insurance', { self: 'no' }, 'grinder', 'self_health'],
    ['emergency fund below 1× salary', { ef: 99_999 }, 'grinder', 'ef1'],
    ['applicable term insurance missing', { term: 'no' }, 'strategist', 'term'],
    ['emergency fund below 3× salary', { ef: 2_99_999 }, 'strategist', 'ef3'],
    ['emergency fund below 6× salary', { ef: 5_99_999 }, 'money_master', 'ef6'],
    ['applicable family health missing', { fam: 'no' }, 'money_master', 'family_health'],
    ['investments not sure', { inv: null }, 'money_master', 'unconfirmed'],
  ] as const)('%s → at most %s', (_name, change, max, cap) => {
    const a = run({ ...STRONG, ...change });
    expect(a.result.identity).toBe(max);
    expect(a.result.reasons.map((r) => r.cap)).toContain(cap);
  });

  it('emergency fund exactly 1×, 3× and 6× salary clears that cap', () => {
    expect(run({ ...STRONG, ef: 1_00_000 }).internal.caps.map((c) => c.cap)).not.toContain('ef1');
    expect(run({ ...STRONG, ef: 3_00_000 }).internal.caps.map((c) => c.cap)).not.toContain('ef3');
    expect(run({ ...STRONG, ef: 6_00_000 }).internal.caps.map((c) => c.cap)).not.toContain('ef6');
  });

  it('the most restrictive cap wins when several apply', () => {
    const a = run({ ...STRONG, self: 'no', term: 'no', ef: 2_00_000 });
    expect(a.result.identity).toBe('grinder');
    expect(a.internal.caps.map((c) => c.cap)).toEqual(['self_health', 'term', 'ef3', 'ef6']);
    expect(a.result.reasons).toEqual([{ cap: 'self_health', confirm: false }]);
  });

  it('income alone never decides identity: a ₹10 lakh salary with no savings is still capped', () => {
    const a = run({ ...STRONG, salary: 10_00_000, ef: 0 });
    expect(a.result.identity).toBe('grinder');
  });

  it('when the score, not a cap, decides, the milestone points at the top next step', () => {
    // No caps apply, but fixed costs above the reference and no investing leave the score at exactly
    // 80: The Money Master (The High Roller needs more than 80).
    const a = run({ ...STRONG, inv: 0, home: 45_000 });
    expect(a.internal.score).toBe(80);
    expect(a.result.identity).toBe('money_master');
    expect(a.result.reasons).toEqual([]);
    expect(a.result.next.kind).toBe('improve');
    expect(a.result.next.step).toBe(a.result.steps[0]!.key);
  });
});

describe('golden: PR-BRD §08 assessment rows', () => {
  it('Unknown insurance → provisional, with a follow-up step', () => {
    const a = run({ ...STRONG, self: 'unknown' });
    expect(a.result.provisional).toBe(true);
    expect(a.result.identity).toBe('grinder');
    expect(a.result.reasons).toEqual([{ cap: 'self_health', confirm: true }]);
    expect(a.result.steps.find((s) => s.key === 'health')).toEqual({
      key: 'health',
      confirm: true,
      amount: null,
    });
  });

  it('Unknown dependants (term "Not sure") → provisional and a follow-up', () => {
    const a = run({ ...STRONG, term: 'unknown' });
    expect(a.result.provisional).toBe(true);
    expect(a.result.steps.some((s) => s.key === 'term' && s.confirm)).toBe(true);
  });

  it('Family costs reported but "no dependants" answered → check_dependents flag', () => {
    expect(run({ ...STRONG, term: 'na', family: 5_000 }).result.flags).toContain(
      'check_dependents',
    );
  });

  it('Score override: no false High Roller while protection is unknown', () => {
    for (const change of [
      { fam: 'unknown' },
      { term: 'unknown' },
      { ef: null },
      { inv: null },
    ] as const) {
      const a = run({ ...STRONG, ...change });
      expect(a.result.identity, JSON.stringify(change)).not.toBe('high_roller');
      expect(a.result.provisional).toBe(true);
    }
  });

  it('Mandatory deficit: steps lead with closing the gap; no negative contribution', () => {
    const a = run({ salary: 30_000, home: 20_000, daily: 10_000, family: 5_000, life: 0 });
    expect(a.result.plan.deficit).toBe(rupees(5_000));
    expect(a.result.steps[0]).toEqual({
      key: 'deficit',
      confirm: false,
      amount: rupees(5_000),
      fixedCostsGap: rupees(5_000),
    });
  });
});

describe('golden: next steps (PR-BRD §07)', () => {
  it('shows at most three, in the BRD rank order', () => {
    const a = run({ self: 'no', fam: 'no', term: 'no', ef: 0, inv: 0, life: 9_000 });
    expect(a.result.steps.map((s) => s.key)).toEqual(['health', 'term', 'emergency']);
    expect(a.result.steps[0]!.missing).toBe('both');
  });

  it('offers wealth building when no gap remains', () => {
    const a = run({ ...STRONG, inv: 50_000 });
    expect(a.result.steps).toEqual([
      { key: 'grow', confirm: false, amount: null, emergencyComplete: true },
    ]);
  });
});

describe('golden: bridge story (PR-Bridge)', () => {
  it('no quiz: 8 of 20 planks, obstacle "spends money without a clear monthly plan"', () => {
    expect(NO_QUIZ_BRIDGE).toEqual({ stage: 'no_quiz', obstacle: 'unplanned' });
    expect(BRIDGE_PLANKS.no_quiz).toBe(8);
    expect(BRIDGE_TOTAL_PLANKS).toBe(20);
  });

  it('planks by identity: 2 / 8 / 12 / 16 / 20', () => {
    expect(BRIDGE_PLANKS).toEqual({
      no_quiz: 8,
      rookie: 2,
      grinder: 8,
      strategist: 12,
      money_master: 16,
      high_roller: 20,
    });
  });

  it('the stage is the identity; The High Roller crosses with no obstacle', () => {
    expect(run(STRONG).result.bridge).toEqual({ stage: 'high_roller', obstacle: null });
    expect(run().result.bridge.stage).toBe('grinder');
  });

  // Peel gaps off one at a time: each removal exposes the next obstacle in priority order.
  it('shows the highest-priority real gap, in PR-Bridge §2 order', () => {
    const fam = 'unknown' as const; // caps below High Roller without ever triggering a scene
    const ladder: [Partial<SimpleQuiz>, string][] = [
      [
        {
          age: 29,
          salary: 60_000,
          home: 10_000,
          daily: 5_000,
          family: 2_000,
          emi: 19_000,
          life: 30_000,
        },
        'deficit',
      ],
      [
        {
          age: 29,
          salary: 60_000,
          home: 20_000,
          daily: 5_000,
          family: 2_000,
          emi: 19_000,
          life: 3_000,
        },
        'essentials',
      ],
      [
        {
          age: 29,
          salary: 60_000,
          home: 10_000,
          daily: 5_000,
          family: 2_000,
          emi: 19_000,
          life: 3_000,
        },
        'debt',
      ],
      [{ ...STRONG, fam, self: 'no' }, 'health'],
      [{ ...STRONG, fam, term: 'no' }, 'term'],
      [{ ...STRONG, fam, ef: 5_99_999 }, 'emergency'],
      [{ ...STRONG, fam, inv: 5_000 }, 'investing'],
      [{ ...STRONG, fam, life: 15_000, inv: 1_00_000 }, 'lifestyle'],
      [{ ...STRONG, fam, inv: 50_000 }, 'unplanned'],
    ];
    for (const [q, obstacle] of ladder)
      expect(run(q).result.bridge.obstacle, obstacle).toBe(obstacle);
  });

  it('high debt means EMIs above 30% of salary: exactly 30% is not high debt (PROPOSED)', () => {
    const base = {
      age: 29,
      salary: 60_000,
      home: 10_000,
      daily: 5_000,
      family: 2_000,
      life: 3_000,
    };
    expect(run({ ...base, emi: 18_000 }).result.bridge.obstacle).not.toBe('debt');
    expect(run({ ...base, emi: 18_000.01 }).result.bridge.obstacle).toBe('debt');
  });

  it('"Not sure" answers never trigger a scene', () => {
    const a = run({ ...STRONG, self: 'unknown', term: 'unknown', ef: null, inv: null });
    expect(a.result.bridge.obstacle).toBe('unplanned');
  });

  it('a Strategist who already has insurance skips the insurance obstacles', () => {
    const a = run({ ...STRONG, ef: 2_00_000 });
    expect(a.result.identity).toBe('strategist');
    expect(a.result.bridge.obstacle).toBe('emergency');
  });
});
