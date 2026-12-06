import { describe, it } from 'vitest';
import fc from 'fast-check';
import { assess } from '../../src/assessment';
import { BENCHMARKS_V1 } from '../../src/benchmarks';
import { rupees } from '../../src/money';
import { answers, type SimpleQuiz } from '../helpers';
import { answersOfState, expectParity, siteInputOf } from './compare';
import { site, siteQuiz, type SiteQuizState } from './site';

const CITIES = BENCHMARKS_V1.cities.map((c) => c.name);
// 20,000 runs each; under Turbo they share the CPU with lint, typecheck and the other test files.
const PROPERTY_TIMEOUT_MS = 60_000;
const rs = (max: number) => fc.integer({ min: 0, max });
// Amounts that cluster where the edges are: round thousands and arbitrary rupees.
const money = (max: number) =>
  fc.oneof(
    rs(max),
    rs(max / 500).map((n) => n * 500),
  );

/** Everything the paisaroll.com quiz UI can produce (levelquiz.js limits). */
const uiState: fc.Arbitrary<SiteQuizState> = fc.record({
  age: fc.integer({ min: 18, max: 60 }),
  city: fc.constantFrom(...CITIES, 'other', ''),
  salary: fc.oneof(
    fc.integer({ min: 1_000, max: 10_00_000 }),
    fc.integer({ min: 2, max: 400 }).map((n) => n * 500),
  ),
  extra: fc.oneof(fc.constant(0), rs(1_00_000)),
  home: money(1_50_000),
  daily: money(60_000),
  family: money(60_000),
  emi: fc.oneof(fc.constant(0), money(2_00_000)),
  life: money(60_000),
  self: fc.constantFrom('yes', 'no', 'unknown'),
  fam: fc.constantFrom('yes', 'no', 'unknown', 'na'),
  term: fc.constantFrom('yes', 'no', 'unknown', 'na'),
  premium: money(30_000),
  ef: money(60_00_000),
  efU: fc.boolean(),
  inv: money(3_00_000),
  invU: fc.boolean(),
  set: fc.constant({}),
});

describe('parity with paisaroll.com: quiz results (property)', () => {
  it(
    'matches the site on every UI-reachable input, including the bridge obstacle',
    () => {
      fc.assert(
        fc.property(uiState, (st) => {
          const ours = assess(answersOfState(st));
          const theirs = site.calculate(siteQuiz.toInput(st));
          expectParity(ours, theirs, siteQuiz.compute(st).obstacle);
        }),
        { numRuns: 20_000 },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  // Engine-level inputs beyond the UI: unknown or zero salary, ages and cities outside the workbook,
  // own-health "N/A", a tracker Roll opening and Roll spend. Expenses stay known: the site's UI has no
  // "Not sure" for them (see the unknown-expense tests for the engine's rule).
  it(
    'matches the site engine beyond the UI limits',
    () => {
      const q: fc.Arbitrary<SimpleQuiz> = fc.record({
        age: fc.oneof(fc.integer({ min: 10, max: 75 }), fc.constant(null)),
        city: fc.oneof(fc.constantFrom(...CITIES, 'Bangalore', 'Goa'), fc.constant(null)),
        salary: fc.oneof(fc.constant(null), fc.constant(0), money(5_00_000)),
        extra: fc.oneof(fc.constant(0), rs(50_000)),
        home: money(1_50_000),
        daily: money(60_000),
        family: money(60_000),
        emi: money(1_00_000),
        life: money(60_000),
        self: fc.constantFrom('yes', 'no', 'unknown', 'na'),
        fam: fc.constantFrom('yes', 'no', 'unknown', 'na'),
        term: fc.constantFrom('yes', 'no', 'unknown', 'na'),
        premium: money(20_000),
        ef: fc.oneof(fc.constant(null), money(40_00_000)),
        inv: fc.oneof(fc.constant(null), money(2_00_000)),
      });
      const roll = fc.record(
        { rollOpening: money(2_00_000), rollSpend: money(1_00_000) },
        { requiredKeys: [] },
      );
      fc.assert(
        fc.property(q, roll, (x, r) => {
          const ours = assess(answers(x), {
            ...(r.rollOpening === undefined ? {} : { rollOpening: rupees(r.rollOpening) }),
            ...(r.rollSpend === undefined ? {} : { rollSpend: rupees(r.rollSpend) }),
          });
          expectParity(ours, site.calculate(siteInputOf(x, r)));
        }),
        { numRuns: 20_000 },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
