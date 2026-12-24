import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/allocation';
import { assess } from '../../src/assessment';
import { ASSESSMENT_CONFIG_V1, IDENTITIES } from '../../src/assessment/config';
import { identityForScore } from '../../src/assessment/score';
import {
  ageBand,
  BENCHMARKS_V1,
  BRACKETS,
  classifySalary,
  salaryAnchors,
} from '../../src/benchmarks';
import { BRIDGE_PLANKS, BRIDGE_TOTAL_PLANKS } from '../../src/bridge-scene';
import { bucketOf, categorize, CATEGORIES_V1, CATEGORY_IDS } from '../../src/categories';
import type { LocalDate } from '../../src/dates';
import { EMI_LOAN_TYPES } from '../../src/emi';
import { goalRewardCheck } from '../../src/goals';
import { closeDay, COIN_RULES, HABIT_DAILY_CAP, referralCheck } from '../../src/habits';
import { vsUsual } from '../../src/insights';
import { formatInrCompact, paise, percentOf, rupees, type Paise } from '../../src/money';
import { parseEntries } from '../../src/parser';
import { attributeCycle, closeRoll } from '../../src/roll';
import { answers, type SimpleQuiz } from '../helpers';
import { allMoney, money, num, table, TABLES } from './spec-doc';

// The tables of docs/engineering/engine-spec.md, read from the document and compared with the code, so
// neither can change alone. The last describe lists every table in the spec with the test that covers
// it, and every vector ID; a table or vector added to the spec fails there until it has a test.
//
// Never edit an expected value to make a test pass: the spec and the code disagree, so ask the owner.

const day = (d: string) => d as LocalDate;
const inr = (p: Paise) => p / 100;
const bps = (cell: string) => Math.round(num(cell) * 100);

describe('§3 benchmarks', () => {
  it('§3.1 rules sheet', () => {
    const r = BENCHMARKS_V1.rules;
    expect(table('3.1#1').rows.map(([rule, value]) => [rule, num(value!)])).toEqual([
      ['Emergency target multiple', r.emergencyTargetMultiple],
      ['Emergency rate', r.emergencyRateBps / 100],
      ['Lifestyle rate', r.lifestyleRateBps / 100],
      ['Roll rate before EF complete', r.rollRateBeforeEmergencyCompleteBps / 100],
      ['Roll rate after EF complete', r.rollRateAfterEmergencyCompleteBps / 100],
      ['Roll cap multiple', r.rollCapMultiple],
      ['Salary rounding', r.salaryRoundingInr],
    ]);
  });

  it('§3.2 city factors: the 15 cities and no other', () => {
    const spec = table('3.2#1').rows.flatMap((c) =>
      [0, 2, 4].map((i) => [c[i], Math.round(num(c[i + 1]!) * 10_000)]),
    );
    expect(Object.fromEntries(spec)).toEqual(
      Object.fromEntries(BENCHMARKS_V1.cities.map((c) => [c.name, c.factorBps])),
    );
    expect(spec).toHaveLength(15);
  });

  const profiles = table('3.4#1').rows;
  it('§3.4 has the 27 Mumbai anchors', () => expect(profiles).toHaveLength(27));

  it.each(profiles.map((r) => [`${r[0]} ${r[1]}`, r] as const))('§3.4 %s', (_, row) => {
    const [ageMin, ageMax] = row[0]!.split('–').map(Number) as [number, number];
    const bracket = BRACKETS.find((b) => b === row[1])!;
    const band = ageBand(ageMin)!;
    expect([band.ageMin, band.ageMax]).toEqual([ageMin, ageMax]);
    const { salaryInr, sharesBps: s } = band.anchors[bracket];
    const essentials = Object.values(s).reduce((a, b) => a + b, 0);
    const r = BENCHMARKS_V1.rules;
    const both = r.lifestyleRateBps + r.rollRateBeforeEmergencyCompleteBps;
    expect(row.slice(2).map(num)).toEqual([
      salaryInr,
      ...[
        ...[s.homeBills, s.dailyNeeds, s.family, s.emis, s.health, s.term, essentials],
        ...[r.emergencyRateBps, r.lifestyleRateBps, r.rollRateBeforeEmergencyCompleteBps],
        10_000 - essentials - r.emergencyRateBps - both,
        10_000 - essentials - r.lifestyleRateBps - r.rollRateAfterEmergencyCompleteBps,
      ].map((x) => x / 100),
      inr(percentOf(rupees(salaryInr), essentials)),
    ]);
  });

  const ages = table('3.5#1')
    .head.slice(1)
    .map((h) => Number(h.split('–')[0]));
  it.each(table('3.5#1').rows.map((r) => [r[0]!, r] as const))('§3.5 anchors: %s', (name, row) => {
    const city = name.replace(/ \(.*/, '');
    const cached = BENCHMARKS_V1.salaryMaster.filter((m) => m.city === city);
    ages.forEach((age, i) => {
      const parts = row[i + 1]!.split(' / ');
      expect(salaryAnchors(age, city)!.map(inr), `${city}, ${age}`).toEqual(parts.map(num));
      // A star marks the cells whose cached workbook value is ₹1,000 below the formula.
      parts.forEach((p, b) => {
        const m = cached.find((x) => x.ageMin === age && x.bracket === BRACKETS[b])!;
        expect(m.workbookCachedInr, `${city}, ${age}, ${BRACKETS[b]}`).toBe(
          p.endsWith('*') ? num(p) - 1_000 : undefined,
        );
      });
    });
  });

  it('§3.6 salary band: at an anchor and one paisa below it', () => {
    const [A, C, P] = [rupees(45_000), rupees(60_000), rupees(80_000)] as const;
    const of = (s: number) => classifySalary(paise(s), [A, C, P]);
    const key = (label: string) => label.toLowerCase().replace(' ', '_');
    expect(table('3.6#1').rows.map(([band]) => key(band!))).toEqual([
      of(A - 1),
      of(A),
      of(C),
      of(P),
    ]);
    expect([of(C - 1), of(P - 1)]).toEqual(['affordable', 'comfortable']);
  });
});

describe('§5.5 D5 worked examples', () => {
  it.each(table('5.5#1').rows)('%s: essentials %s, lifestyle %s', (_id, ...c) => {
    const [ess, life, essOver, draw, excess, closing] = c.map(money);
    const plan = allocate({
      salary: rupees(60_000),
      mandatory: rupees(30_000),
      emergencyOpening: paise(0),
      rollOpening: paise(0),
    });
    const a = attributeCycle({
      essentialsPlanned: rupees(30_000),
      essentialsActual: ess!,
      lifestylePlanned: plan.lifestyle,
      lifestyleActual: life!,
      rollOpening: paise(0),
      rollContribution: plan.roll,
    });
    expect([a.essentialsOverspend, a.rollDrawdown, a.excess, a.rollClosing]).toEqual([
      essOver,
      draw,
      excess,
      closing,
    ]);
  });

  it.each(table('5.5#2').rows)('%s: %s', (_id, setup, life, draw, excess, closing) => {
    // "Scenario 15: S ₹60,000, M ₹30,000, E ₹3,60,000, R ₹0 → …"
    const [salary, mandatory, emergencyOpening, rollOpening] = allMoney(setup!) as [
      Paise,
      Paise,
      Paise,
      Paise,
    ];
    const plan = allocate({ salary, mandatory, emergencyOpening, rollOpening });
    const a = attributeCycle({
      essentialsPlanned: mandatory,
      essentialsActual: mandatory,
      lifestylePlanned: plan.lifestyle,
      lifestyleActual: money(life!),
      rollOpening,
      rollContribution: plan.roll,
    });
    expect([a.rollDrawdown, a.excess, a.rollClosing]).toEqual(
      [draw, excess, closing].map((x) => money(x!)),
    );
  });
});

describe('§6 categories', () => {
  it('§6.1 every category and its bucket', () => {
    const spec: Record<string, string> = {};
    for (const [categories, bucket] of table('6.1#1').rows)
      for (const m of categories!.matchAll(/\((\w+)\)/g))
        spec[m[1]!] = /\((\w+)\)/.exec(bucket!)![1]!;
    expect(spec).toEqual(Object.fromEntries(CATEGORY_IDS.map((c) => [c, bucketOf(c)])));
  });

  const idOf = (label: string) => CATEGORIES_V1.categories.find((c) => c.label === label)!.id;
  const words = table('6.3#1').rows.flatMap(([label, list]) =>
    list === '—' ? [] : list!.split(', ').map((w) => [w, idOf(label!)] as const),
  );
  it.each(words)('§6.3 dictionary: "%s" is %s', (word, category) => {
    expect(categorize([word])).toBe(category);
  });
});

describe('§7 score (internal)', () => {
  /** I4 of §17.6, whose reference essentials are ₹49,825. */
  const I4: Partial<SimpleQuiz> = {
    ...{ age: 30, city: 'Mumbai', salary: 1_00_000, home: 20_000, daily: 12_000, family: 5_000 },
    ...{ emi: 3_000, life: 8_000, self: 'yes', fam: 'yes', term: 'yes', ef: 4_00_000, inv: 30_000 },
  };
  const component = (q: Partial<SimpleQuiz>) =>
    assess(answers({ ...I4, ...q })).internal.components;

  it('§7.2 cash flow: each "M ≤ x × ref" row at its edge, and the next row one paisa above', () => {
    const rows = table('7.2#1').rows.map(([when, points]) => ({
      when: when!,
      points: num(points!),
    }));
    const bands = rows.filter((r) => r.when.includes('× ref'));
    expect(bands).toHaveLength(4);
    const ref = 49_825_00;
    const at = (m: number) =>
      component({ home: m / 100, daily: 0, family: 0, emi: 0, life: 0 }).cashflow;
    bands.forEach((b, i) => {
      const edge = Math.floor((ref * Math.round(num(b.when) * 100)) / 100);
      expect(at(edge), b.when).toEqual({ points: b.points, weight: 25, status: 'ok' });
      const next = bands[i + 1] ?? rows.at(-1)!;
      expect(at(edge + 1).points, `just above ${b.when}`).toBe(next.points);
    });
  });

  it('§7.2 health: points and weight for each answer', () => {
    const [yes, no, unsure, na] = table('7.2#2').rows.map((r) => r[0]);
    expect([yes, no, unsure, na?.slice(0, 3)]).toEqual(['Yes', 'No', 'Not sure', 'N/A']);
    expect(component({}).health).toEqual({ points: 20, weight: 20, status: 'ok' });
    expect(component({ self: 'no', fam: 'no' }).health).toEqual({
      points: 0,
      weight: 20,
      status: 'ok',
    });
    for (const q of [{ self: 'unknown' }, { fam: 'unknown' }, { self: 'na' }] as const)
      expect(component(q).health).toEqual({ points: 10, weight: 20, status: 'unknown' });
    expect(component({ fam: 'na' }).health).toEqual({ points: 10, weight: 10, status: 'ok' });
  });

  it('§7.4 bands: the top of each belongs to it, just above is the next', () => {
    const of = (s: number) => identityForScore(s, ASSESSMENT_CONFIG_V1);
    const rows = table('7.4#1').rows;
    const keys = rows.map((r) => /\((\w+)\)/.exec(r[2]!)![1]);
    rows.forEach(([score], i) => {
      const top = Number(score!.split('–')[1]);
      expect(of(top), score).toBe(keys[i]);
      if (top < 100) expect(of(top + 1e-9), `above ${top}`).toBe(keys[i + 1]);
    });
    expect(of(0)).toBe(keys[0]);
  });
});

describe('§8 identity', () => {
  it('§8.1 names and lines', () => {
    expect(
      Object.fromEntries(table('8.1#1').rows.map(([k, name, line]) => [k, { name, line }])),
    ).toEqual(IDENTITIES);
  });

  const OK: Partial<SimpleQuiz> = {
    ...{ age: 30, salary: 1_00_000, home: 20_000, daily: 12_000, family: 5_000, emi: 3_000 },
    ...{ life: 8_000, self: 'yes', fam: 'yes', term: 'yes', premium: 0, ef: 6_00_000, inv: 40_000 },
  };
  const CASES: Record<string, Partial<SimpleQuiz>[]> = {
    no_income: [{ salary: null }, { salary: 0 }],
    basic_living: [{ home: 83_001 }],
    overspend: [{ life: 60_001 }],
    self_health: [{ self: 'no' }, { self: 'unknown' }],
    ef1: [{ ef: 99_999 }, { ef: null }],
    term: [{ term: 'no' }, { term: 'unknown' }],
    ef3: [{ ef: 2_99_999 }],
    ef6: [{ ef: 5_99_999 }],
    family_health: [{ fam: 'no' }, { fam: 'unknown' }],
    unconfirmed: [{ life: null }, { premium: null }, { inv: null }],
  };
  it('§8.2 lists these caps', () => {
    expect(table('8.2#1').rows.map((r) => r[0])).toEqual(Object.keys(CASES));
    expect(assess(answers(OK)).internal.caps).toEqual([]);
  });
  it.each(table('8.2#1').rows)('§8.2 %s when %s: at most %s', (key, _when, most) => {
    for (const q of CASES[key!]!) {
      const { result, internal } = assess(answers({ ...OK, ...q }));
      const cap = internal.caps.find((c) => c.cap === key);
      expect(cap && IDENTITIES[cap.max].name, JSON.stringify(q)).toBe(most);
      const order = Object.keys(IDENTITIES);
      expect(order.indexOf(result.identity)).toBeLessThanOrEqual(order.indexOf(cap!.max));
    }
  });
});

it('§10.1 planks per stage (render-only)', () => {
  const t = table('10.1#1');
  expect(Object.fromEntries(t.rows.map(([stage, planks]) => [stage, num(planks!)]))).toEqual(
    BRIDGE_PLANKS,
  );
  expect(num(t.head[1]!)).toBe(BRIDGE_TOTAL_PLANKS);
});

describe('§12 goals, streaks, coins and referrals', () => {
  const PASSES = {
    goalCreatedOn: day('2026-11-06'),
    target: rupees(15_000),
    depositDates: ['2026-11-10', '2026-11-17', '2026-11-24', '2026-12-01'].map(day),
    balance: { amount: rupees(20_000), setOn: day('2026-12-06') },
    today: day('2026-12-06'),
  };
  const FAILS: Record<string, Partial<typeof PASSES>> = {
    goal_too_new: { goalCreatedOn: day('2026-11-07') },
    target_too_small: { target: rupees(1_999) },
    too_few_deposits: { depositDates: PASSES.depositDates.slice(1) },
    balance_not_recent: { balance: { amount: rupees(20_000), setOn: day('2026-11-28') } },
  };
  it('§12.1 goal reward: each check fails alone, under its own key', () => {
    expect(goalRewardCheck(PASSES)).toEqual({ eligible: true, failed: [] });
    expect(table('12.1#2').rows.map((r) => r[2])).toEqual(Object.keys(FAILS));
    for (const [key, x] of Object.entries(FAILS))
      expect(goalRewardCheck({ ...PASSES, ...x })).toEqual({ eligible: false, failed: [key] });
  });

  it('§12.2 closing a day: the four rows', () => {
    const s = (current: number, best: number, freezesHeld: number) => ({
      current,
      best,
      freezesHeld,
    });
    expect(table('12.2#1').rows.map((r) => r[2])).toEqual(['extended', 'idle', 'frozen', 'broken']);
    expect(closeDay(s(5, 5, 1), true)).toMatchObject({ outcome: 'extended', state: s(6, 6, 1) });
    expect(closeDay(s(2, 9, 0), true)).toMatchObject({ outcome: 'extended', state: s(3, 9, 0) });
    expect(closeDay(s(0, 9, 2), false)).toMatchObject({ outcome: 'idle', state: s(0, 9, 2) });
    expect(closeDay(s(5, 9, 2), false)).toMatchObject({ outcome: 'frozen', state: s(5, 9, 1) });
    expect(closeDay(s(5, 9, 0), false)).toMatchObject({ outcome: 'broken', state: s(0, 9, 0) });
  });

  it('§12.4 earn table: coins, monthly limit and whether the daily cap applies', () => {
    const rows = table('12.4#1').rows;
    expect(
      rows.map(([key, coins, limit, habit]) => [
        key,
        num(coins!),
        Number(/(\d+) per calendar month/.exec(limit!)?.[1] ?? 0),
        habit!.startsWith('Yes'),
      ]),
    ).toEqual(
      Object.entries(COIN_RULES).map(([key, r]) => [
        key,
        r.coins,
        'perMonth' in r ? r.perMonth : 0,
        r.habit,
      ]),
    );
    expect(HABIT_DAILY_CAP).toBe(200); // rule 1
  });

  it('§12.5 referral: each check fails alone, under its own key', () => {
    const ok = { phoneNew: true, deviceNew: true, integrityPassed: true, setupFinished: true };
    expect(referralCheck(ok)).toEqual({ eligible: true, failed: [] });
    expect(table('12.5#1').rows.map((r) => r[1])).toEqual(
      Object.keys(ok).map((k) => referralCheck({ ...ok, [k]: false }).failed.join()),
    );
  });
});

describe('§15.1 accepted amount forms', () => {
  const READ: Record<string, [string, number][]> = {
    Plain: [['240', 240]],
    'Rupee sign or Rs prefix': [
      ['₹240', 240],
      ['Rs 240', 240],
      ['Rs.240', 240],
    ],
    Grouping: [
      ['1,200', 1_200],
      ['1,20,000', 1_20_000],
    ],
    Decimal: [['99.50', 99.5]],
    'Thousands suffix': [['2.5k', 2_500]],
    Suffixes: [
      ['240rs', 240],
      ['240/-', 240],
    ],
    'Words after the number': [
      ['250 rupees', 250],
      ['250 rupaye', 250],
    ],
  };
  const [multipliers, ...rest] = [...table('15.1#1').rows].reverse();
  it('lists these forms, and the multipliers (D-18, below)', () => {
    expect(rest.map((r) => r[0]).reverse()).toEqual(Object.keys(READ));
    expect(multipliers![0]).toBe('Hinglish multipliers');
  });
  it.each(rest)('%s: %s', (form, example) => {
    const read = READ[form!]!;
    for (const [text, amount] of read) {
      expect(example).toContain(text);
      const { items, unparsed } = parseEntries(`${text} petrol`);
      expect([items.map((i) => inr(i.amount)), unparsed], text).toEqual([[amount], []]);
    }
  });
});

it('§16.1 calculator presets', () => {
  const rows = table('16.1#1').rows;
  expect(rows.map((r) => r[0]!.toLowerCase())).toEqual(Object.keys(EMI_LOAN_TYPES));
  for (const [type, amount, range, tenure, choices, rate, rates] of rows) {
    const p = EMI_LOAN_TYPES[type!.toLowerCase() as keyof typeof EMI_LOAN_TYPES];
    expect([p.defaultAmount, p.minAmount, p.maxAmount]).toEqual([
      money(amount!),
      ...allMoney(range!),
    ]);
    expect([p.defaultTenureMonths, p.defaultRateBps]).toEqual([num(tenure!), bps(rate!)]);
    expect([p.minRateBps, p.maxRateBps]).toEqual(rates!.split('–').map(bps));
    const months = choices!.endsWith('years') ? 12 : 1;
    const listed = choices!.split(/[–,]/).map((c) => num(c) * months);
    expect([p.minTenureMonths, p.maxTenureMonths]).toEqual([listed[0], listed.at(-1)]);
    if (choices!.includes(',')) expect(p.tenureMonthsOptions).toEqual(listed);
  }
});

describe('§17.1 workbook scenarios', () => {
  it.each(table('17.1#1').rows)('%s %s', (_n, _name, ...c) => {
    const [salary, mandatory, emergencyOpening, rollOpening, rollSpend] = c
      .slice(0, 5)
      .map(money) as [Paise, Paise, Paise, Paise, Paise];
    const p = allocate({ salary, mandatory, emergencyOpening, rollOpening });
    const roll = closeRoll({ opening: rollOpening, contribution: p.roll, spend: rollSpend });
    expect([
      inr(p.emergencyTarget),
      p.emergencyComplete ? 'Yes' : 'No',
      ...[p.emergency, p.lifestyle, p.roll, p.investment, roll.closing, p.deficit, roll.excess].map(
        inr,
      ),
    ]).toEqual([num(c[5]!), c[6], ...c.slice(7).map(num)]);
  });
});

it.each(table('17.2#1').rows)('§17.2 S ₹%s, M ₹%s: rounded to the paisa', (...c) => {
  const [salary, mandatory, ...lines] = c.slice(0, 6).map(money) as [Paise, Paise, ...Paise[]];
  const p = allocate({ salary, mandatory, emergencyOpening: paise(0), rollOpening: paise(0) });
  expect([p.emergency, p.lifestyle, p.roll, p.investment]).toEqual(lines);
});

/**
 * Examples where the spec states its own reading and the code does something else (§20). Each `it.fails`
 * passes while they differ and goes red once the code follows the spec: make it a plain test then. The
 * code's present answer is asserted beside the other vectors. The decision is the owner's.
 */
describe('§20: the spec’s reading, not built', () => {
  const I11: Partial<SimpleQuiz> = {
    ...{ age: 25, salary: null, home: 14_000, daily: 6_000, family: 0, emi: 3_500, life: 4_000 },
    ...{ self: 'yes', fam: 'na', term: 'na', ef: 0, inv: 0 },
  };
  it.fails('D-6, §17.6 I11: an unknown salary is unassessable, with the no-quiz bridge', () => {
    expect(assess(answers(I11)).result.bridge).toEqual({ stage: 'no_quiz', obstacle: 'unplanned' });
  });
  it.fails('D-7, §17.6 I12: age 64 alone does not make the result provisional', () => {
    const q: Partial<SimpleQuiz> = {
      ...{ age: 64, salary: 1_00_000, home: 20_000, daily: 12_000, family: 5_000, emi: 3_000 },
      ...{ life: 8_000, self: 'yes', fam: 'yes', term: 'yes', ef: 6_00_000, inv: 30_000 },
    };
    expect(assess(answers(q)).result.provisional).toBe(false);
  });
  it.fails(
    'D-8, §17.11 M-4: ₹2,24,393 in 13 months, the fund that reaches The Money Master',
    () => {
      const q: Partial<SimpleQuiz> = {
        ...{ age: 29, city: 'Pune', salary: 57_000, home: 11_500, daily: 3_000, family: 5_000 },
        ...{
          emi: 7_000,
          life: 7_500,
          self: 'yes',
          fam: 'no',
          term: 'yes',
          ef: 1_14_000,
          inv: 5_000,
        },
      };
      const [action] = assess(answers(q)).result.next.actions;
      expect([action?.amount, action?.etaMonths]).toEqual([rupees(2_24_393), 13]);
    },
  );
  it.fails('D-14, §17.13 IN-4: no "vs usual" until 3 past cycles', () => {
    expect(vsUsual(rupees(12_000), [rupees(10_000), rupees(11_000)])).toBeNull();
  });
  it.fails('D-15, §17.14 P-11: "2 samosa 40" is ₹40', () => {
    expect(parseEntries('2 samosa 40').items.map((i) => inr(i.amount))).toEqual([40]);
  });
  it.fails('D-16, §17.14 P-12: "Lunch 250,80 auto" is ₹250 and ₹80', () => {
    expect(parseEntries('Lunch 250,80 auto').items.map((i) => inr(i.amount))).toEqual([250, 80]);
  });
  it.fails.each([
    ['5 sau doodh', [500]],
    ['2 hazaar petrol', [2_000]],
    ['dedh hazaar rent', [1_500]],
    ['dhai hazaar rent', [2_500]],
    ['dhai sau chai', [250]],
    ['lunch 250 + auto 80', [250, 80]],
    ['lunch 250 & auto 80', [250, 80]],
  ])('D-18, §15.1 and §17.14 P-16, P-17: "%s" is ₹%j', (text, amounts) => {
    expect(parseEntries(text).items.map((i) => inr(i.amount))).toEqual(amounts);
  });
  it.fails('D-2, §17.15 F-5: ₹45,000 is ₹45K and ₹12,34,567 is ₹12L in compact form', () => {
    expect([45_000, 12_34_567].map((r) => formatInrCompact(rupees(r)))).toEqual(['₹45K', '₹12L']);
  });
  it.fails('D-23, §17.12 G-9: a balance below the goal does not hold back the reward', () => {
    const x = {
      goalCreatedOn: day('2026-11-06'),
      target: rupees(15_000),
      depositDates: ['2026-11-10', '2026-11-17', '2026-11-24', '2026-12-01'].map(day),
      balance: { amount: rupees(14_999), setOn: day('2026-11-28') },
      today: day('2026-12-06'),
    };
    expect(goalRewardCheck(x).failed).toEqual(['balance_not_recent']);
  });
});

describe('every table and vector in the spec has a test', () => {
  const here = 'golden/spec-tables.test.ts';
  const assessment = 'golden/spec-vectors.assessment.test.ts';
  const tracker = 'golden/spec-vectors.tracker.test.ts';
  const boundaries = 'conformance/boundaries.conformance.test.ts';
  /** Where each table is tested, or why there is nothing in the engine to test. */
  const COVERED: Record<string, string> = {
    '0.1#1': 'no code: source names',
    '0.3#1': 'no code: labels used in the text',
    '1.3#1': 'money.test.ts',
    '1.4#1': 'version.test.ts',
    '1.5#1': 'no code: where the files are',
    '3.1#1': here,
    '3.2#1': here,
    '3.4#1': here,
    '3.5#1': here,
    '3.6#1': here,
    '4.1#1': 'no code: the symbols of §4.2',
    '4.3#1': 'golden/allocation.golden.test.ts',
    '5.5#1': here,
    '5.5#2': here,
    '6.1#1': here,
    '6.3#1': here,
    '6.3#2': 'no code: proposed words, for the dictionary owner to choose from',
    '7.1#1': boundaries,
    '7.2#1': here,
    '7.2#2': here,
    '7.2#3': boundaries,
    '7.4#1': here,
    '8.1#1': here,
    '8.2#1': here,
    '9.2#1': boundaries,
    '10.1#1': here,
    '10.2#1': 'golden/assessment.golden.test.ts',
    '11.1#1': 'no code: the setup screen’s limits, checked in packages/contracts',
    '11.6#1': 'buckets.test.ts',
    '11.7#1': 'tracker.test.ts',
    '12.1#1': 'goals.test.ts',
    '12.1#2': here,
    '12.2#1': here,
    '12.4#1': here,
    '12.5#1': here,
    '12.6#1':
      'no code: the api awards badges; the engine’s part (No-Spend Hero) is in no-spend.test.ts',
    '13.2#1': tracker,
    '13.4#1': 'buckets.test.ts',
    '13.5#1': 'money-type.test.ts',
    '14#1': 'no code: apps/statement-parser',
    '15.1#1': here,
    '16.1#1': here,
    '17.1#1': here,
    '17.2#1': here,
    '17.3#1': 'golden/assessment.golden.test.ts',
    '17.4#1': assessment,
    '17.5#1': assessment,
    '17.6#1': assessment,
    '17.7#1': assessment,
    '17.8#1': tracker,
    '17.9#1': assessment,
    '17.10#1': tracker,
    '17.11#1': assessment,
    '17.12#1': tracker,
    '17.13#1': tracker,
    '17.14#1': tracker,
    '17.14#2': tracker,
    '17.15#1': tracker,
    '18#1': 'conformance/allocation.conformance.test.ts',
    '19#1': 'no code: open questions',
    '20#1': here,
  };
  const testDir = new URL('../', import.meta.url);

  it('lists every table, each with a test file that exists', () => {
    expect(TABLES.map((t) => t.id)).toEqual(Object.keys(COVERED));
    for (const where of Object.values(COVERED))
      if (!where.startsWith('no code'))
        expect(existsSync(new URL(where, testDir)), where).toBe(true);
  });

  it('every vector ID of §17 is named in a test', () => {
    const tests = (readdirSync(testDir, { recursive: true, encoding: 'utf8' }) as string[])
      .filter((f) => f.endsWith('.test.ts') && !f.endsWith('spec-tables.test.ts'))
      .map((f) => readFileSync(new URL(f, testDir), 'utf8'))
      .join('\n');
    const ids = TABLES.filter((t) => /^17\.([6-9]|1\d)#/.test(t.id)).flatMap((t) =>
      t.rows.map((r) => r[0]!),
    );
    expect(ids.length).toBeGreaterThan(120);
    expect(ids.filter((id) => !new RegExp(`(?<![A-Z-])${id}(?![\\da-z])`).test(tests))).toEqual([]);
  });
});
