// Records paisaroll.com quiz results as parity fixtures, by running the vendored site scripts.
// Run from packages/engine:  node test/parity/record-fixtures.mjs
// Output: test/parity/site/quiz-results.json (inputs + the site's full outputs).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const dir = new URL('./', import.meta.url);
const read = (p) => readFileSync(new URL(p, dir));
const sha = (p) => createHash('sha256').update(read(p)).digest('hex');

const engine = createRequire(import.meta.url)('./site/identity-engine.cjs');
const w = { PRIdentity: engine };
w.window = w;
vm.runInContext(read('site/levelquiz.js').toString('utf8'), vm.createContext({ window: w }));
const Q = w.PRLevelQuiz;

/** A quiz state: the site's own defaults for the age and salary, then the visitor's answers. */
function state(over) {
  const s = Q.fresh();
  Object.assign(s, { age: over.age ?? s.age, salary: over.salary ?? s.salary });
  Q.prefill(s);
  return Object.assign(s, { self: 'yes', fam: 'na', term: 'na', city: 'Mumbai' }, over, {
    set: {},
  });
}

const CASES = {
  // Master plan §11: The Grinder; 23,500 / 7,500 / 5,000 / 2,500 / 11,500; ₹50,000 EF → Strategist, ~7 months.
  'master-plan-11-grinder': state({}),
  // Basic living costs above salary → The Rookie; obstacle: deficit.
  'rookie-basic-living-unaffordable': state({
    age: 22,
    salary: 20_000,
    home: 15_000,
    daily: 6_000,
    family: 2_000,
    life: 2_000,
  }),
  // Lifestyle pushes total spend over salary → capped at The Grinder (overspend); obstacle: deficit.
  'grinder-overspend': state({ ef: 60_000, life: 30_000 }),
  // EMIs above 30% of salary, fixed costs within the age-29 reference (which already includes EMIs) → high debt.
  'grinder-high-debt': state({
    age: 29,
    salary: 60_000,
    home: 10_000,
    daily: 5_000,
    family: 2_000,
    emi: 19_000,
    life: 3_000,
    ef: 30_000,
  }),
  // No own health cover → capped at The Grinder; obstacle: health.
  'grinder-no-self-health': state({ self: 'no', ef: 1_00_000, inv: 5_000 }),
  // Dependants without term cover → capped at The Strategist; obstacle: term.
  'strategist-missing-term': state({ term: 'no', fam: 'yes', ef: 2_00_000, inv: 11_500 }),
  // Emergency fund 2× salary → capped at The Strategist (below 3×); obstacle: emergency.
  'strategist-ef-below-3x': state({ ef: 1_00_000, inv: 11_500 }),
  // Emergency fund 4× salary, all cover in place → The Money Master (below 6×).
  'money-master-ef-below-6x': state({
    salary: 80_000,
    age: 30,
    fam: 'yes',
    term: 'yes',
    premium: 2_000,
    ef: 3_20_000,
    inv: 15_000,
  }),
  // Six months saved, covered, investing at capacity → The High Roller; crosses the bridge.
  'high-roller': state({
    salary: 1_00_000,
    age: 32,
    home: 20_000,
    daily: 10_000,
    family: 5_000,
    life: 10_000,
    fam: 'yes',
    term: 'yes',
    premium: 3_000,
    ef: 6_00_000,
    inv: 40_000,
  }),
  // "Not sure" on insurance and savings → provisional; no confirmed gap → 'unplanned'.
  'provisional-not-sure': state({
    self: 'unknown',
    fam: 'unknown',
    term: 'unknown',
    efU: true,
    invU: true,
  }),
  // Pune: salary band from the city factor; no Mumbai expense ratios (benchmark unavailable).
  'pune-no-expense-benchmark': state({ city: 'Pune', salary: 45_000, ef: 50_000 }),
  // "Other city": unsupported reference → provisional.
  'other-city-unsupported': state({ city: 'other', ef: 50_000 }),
  // Fixed costs above the Mumbai reference → obstacle: excessive essentials.
  'essentials-above-reference': state({
    home: 30_000,
    daily: 8_000,
    family: 2_000,
    life: 3_000,
    ef: 50_000,
  }),
  // Lifestyle above plan; family cover "Not sure" (caps the identity, never a scene) → obstacle: lifestyle.
  'lifestyle-overspend': state({
    salary: 1_00_000,
    age: 32,
    home: 20_000,
    daily: 10_000,
    family: 5_000,
    life: 15_000,
    fam: 'unknown',
    term: 'yes',
    premium: 3_000,
    ef: 6_00_000,
    inv: 1_00_000,
  }),
  // Investing below plan capacity; family cover "Not sure" → obstacle: investing.
  'investing-below-capacity': state({
    salary: 1_00_000,
    age: 32,
    home: 20_000,
    daily: 10_000,
    family: 5_000,
    life: 10_000,
    fam: 'unknown',
    term: 'yes',
    premium: 3_000,
    ef: 6_00_000,
    inv: 5_000,
  }),
};

const out = {
  source: {
    'identity-engine.cjs': sha('site/identity-engine.cjs'),
    'levelquiz.js': sha('site/levelquiz.js'),
    recorded_on: '2026-12-05',
    how: 'node test/parity/record-fixtures.mjs',
  },
  cases: Object.entries(CASES).map(([name, s]) => {
    const quiz = Q.compute(s);
    return { name, state: s, result: engine.calculate(Q.toInput(s)), obstacle: quiz.obstacle };
  }),
};

writeFileSync(new URL('site/quiz-results.json', dir), JSON.stringify(out, null, 2) + '\n');
for (const c of out.cases) {
  const row = [c.name.padEnd(36), c.result.identity.key.padEnd(13), String(c.obstacle).padEnd(11)];
  process.stdout.write(`${row.join(' ')} ${c.result.provisional ? 'provisional' : ''}\n`);
}
