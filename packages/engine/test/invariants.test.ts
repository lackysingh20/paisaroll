/**
 * Engine invariants over thousands of generated profiles. The generator is seeded, so a failure
 * always replays: the message names the profile's number and its answers. (The fast-check properties
 * of engine-spec §18 are in the conformance tests; these loops cover whole quiz profiles, with
 * amounts to the paisa and salaries near every cap.)
 */
import { describe, expect, it } from 'vitest';
import { allocate } from '../src/allocation';
import { assess } from '../src/assessment';
import { levelOf } from '../src/assessment/config';
import { attributeCycle } from '../src/roll';
import { paise, type Paise } from '../src/money';
import { answers, BASE, type Ins, type SimpleQuiz } from './helpers';

const PROFILES = 4_000;

/** mulberry32: a small seeded generator, the same numbers on every machine. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Rand = () => number;
const pick = <T>(rand: Rand, from: readonly T[]): T => from[Math.floor(rand() * from.length)]!;
/** Rupees to the paisa, 0 to max. */
const upTo = (rand: Rand, max: number): number => Math.floor(rand() * (max * 100 + 1)) / 100;

/** A profile with every answer known. Amounts are shares of the salary, so every cap comes up. */
function profile(rand: Rand): SimpleQuiz {
  const salary = pick(rand, [0, 1_000, 45_000, 50_000, 1_00_000, upTo(rand, 3_00_000)]);
  const share = (of: number) => pick(rand, [0, upTo(rand, salary * of)]);
  const cover = (): Ins => pick(rand, ['yes', 'no', 'na'] as const);
  return {
    age: pick(rand, [18, 25, 30, 45, 60]),
    city: pick(rand, ['Mumbai', 'Pune', 'Kolkata']),
    salary,
    extra: share(0.2),
    home: share(0.6),
    daily: share(0.3),
    family: share(0.2),
    emi: share(0.4),
    life: share(0.4),
    self: pick(rand, ['yes', 'no'] as const),
    fam: cover(),
    term: cover(),
    premium: share(0.05),
    ef: pick(rand, [0, salary, salary * 3, salary * 6, upTo(rand, salary * 8)]),
    inv: share(0.5),
  };
}

const UNKNOWABLE = {
  salary: null,
  home: null,
  daily: null,
  family: null,
  emi: null,
  life: null,
  premium: null,
  ef: null,
  inv: null,
  self: 'unknown',
  fam: 'unknown',
  term: 'unknown',
} as const;
type Field = keyof typeof UNKNOWABLE;
const FIELDS = Object.keys(UNKNOWABLE) as Field[];
const EXPENSES: readonly Field[] = ['home', 'daily', 'family', 'emi', 'life', 'premium'];
const without = (q: SimpleQuiz, field: Field): SimpleQuiz => ({ ...q, [field]: UNKNOWABLE[field] });

/** Run a check over the seeded profiles; about a third have some answers "Not sure". */
function each(seed: number, check: (q: SimpleQuiz, label: string) => void): void {
  const rand = seeded(seed);
  for (let i = 0; i < PROFILES; i++) {
    let q = profile(rand);
    if (rand() < 0.35) for (const f of FIELDS) if (rand() < 0.25) q = without(q, f);
    check(q, `seed ${seed}, profile ${i}: ${JSON.stringify(q)}`);
  }
}

/** Every number in a value, with its path. */
function numbers(value: unknown, path = ''): [string, number][] {
  if (typeof value === 'number') return [[path, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([k, v]) => numbers(v, `${path}.${k}`));
}

describe('allocation', () => {
  it('the plan’s lines always add up to the salary, to the paisa', () => {
    const rand = seeded(1);
    for (let i = 0; i < PROFILES; i++) {
      const salary = paise(Math.floor(rand() * 3_00_000_00));
      const x = {
        salary,
        mandatory: paise(Math.floor(rand() * salary * 1.3)),
        emergencyOpening: paise(Math.floor(rand() * salary * 7)),
        rollOpening: paise(Math.floor(rand() * salary * 1.2)),
      };
      const p = allocate(x);
      const lines = [p.emergency, p.lifestyle, p.roll, p.investment];
      const label = `profile ${i}: ${JSON.stringify(x)}`;
      expect(x.mandatory + lines.reduce((a: number, b) => a + b, 0) - p.deficit, label).toBe(
        salary,
      );
      for (const line of [...lines, p.deficit]) {
        expect(Number.isSafeInteger(line) && line >= 0, label).toBe(true);
      }
      // Money left over and a deficit never appear together.
      if (p.deficit > 0) expect(lines, label).toEqual([0, 0, 0, 0]);
    }
  });

  it('a cycle’s lifestyle overspend is always the Roll used plus the excess', () => {
    const rand = seeded(2);
    const amount = (): Paise => paise(Math.floor(rand() * 50_000_00));
    for (let i = 0; i < PROFILES; i++) {
      const x = {
        essentialsPlanned: amount(),
        essentialsActual: amount(),
        lifestylePlanned: amount(),
        lifestyleActual: amount(),
        rollOpening: amount(),
        rollContribution: amount(),
      };
      const r = attributeCycle(x);
      const label = `cycle ${i}: ${JSON.stringify(x)}`;
      expect(r.rollDrawdown + r.excess, label).toBe(r.lifestyleOverspend);
      expect(r.rollClosing + r.rollDrawdown, label).toBe(x.rollOpening + x.rollContribution);
      for (const [path, n] of numbers(r))
        expect(n, `${path} in ${label}`).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('assessment', () => {
  it('no number in the result is ever negative or a fraction of a paisa', () => {
    each(3, (q, label) => {
      for (const [path, n] of numbers(assess(answers(q)).result)) {
        expect(n >= 0 && Number.isSafeInteger(n), `${path} = ${n} in ${label}`).toBe(true);
      }
    });
  });

  it('the same answers always give the same result, and are never changed', () => {
    each(4, (q, label) => {
      const input = answers(q);
      const first = assess(input);
      expect(assess(input), label).toEqual(first);
      expect(assess(answers(q)), label).toEqual(first);
      expect(input, label).toEqual(answers(q));
    });
  });
});

describe('an extra "Not sure" never raises the level', () => {
  const level = (q: SimpleQuiz) => levelOf(assess(answers(q)).result.identity);
  it.each(FIELDS.filter((f) => !EXPENSES.includes(f)))('%s', (field) => {
    each(5, (q, label) => {
      expect(level(without(q, field)), label).toBeLessThanOrEqual(level(q));
    });
  });

  it.each(EXPENSES)('%s: the result is provisional and never The High Roller', (field) => {
    each(6, (q, label) => {
      const { result } = assess(answers(without(q, field)));
      expect(result.provisional, label).toBe(true);
      expect(result.identity, label).not.toBe('high_roller');
    });
  });

  /**
   * OPEN, owner question 1 in docs/plans/status/lane-F-2026-12-24.md: for an expense the rule doesn't
   * hold today. The engine does what engine-spec §7.2 and §8.2 say: an unknown expense is left out of
   * the spending, so a spending cap can lift, and more of the investing can count as paid from salary.
   * `it.fails` passes while that is so and goes red once the rule holds; make these plain tests then.
   */
  const SAFE: Partial<SimpleQuiz> = { self: 'yes', fam: 'na', term: 'na', premium: 0 };
  const raised = (q: Partial<SimpleQuiz>, field: Field) => {
    const full = { ...BASE, ...SAFE, ...q };
    expect(level(without(full, field))).toBeLessThanOrEqual(level(full));
  };

  it.fails('daily needs: spending above salary stops showing, so its cap lifts', () => {
    raised(
      { salary: 50_000, home: 40_000, daily: 12_000, family: 0, life: 0, ef: 60_000 },
      'daily',
    );
  });

  it.fails('lifestyle: more of the investing counts as paid from salary', () => {
    raised(
      {
        age: 18,
        salary: 45_000,
        home: 9_000,
        daily: 12_000,
        family: 1_000,
        emi: 9_000,
        life: 13_000,
        ef: 2_70_000,
        inv: 4_000,
      },
      'life',
    );
  });
});
