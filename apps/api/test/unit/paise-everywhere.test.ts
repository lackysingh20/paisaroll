import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Money is integer paise in every response (product rule 4), read from the committed OpenAPI
 * documents, and the api does no float arithmetic on it.
 */
type Json = Record<string, unknown>;
interface NumberField {
  /** "getCoins 200 balance": the operation, the status and the path to the field. */
  at: string;
  name: string;
  types: string[];
  /** The named schema it is written in. */
  within: string | undefined;
}

function numberFields(file: string): NumberField[] {
  const doc = JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url),
      'utf8',
    ),
  ) as {
    paths: Record<string, Record<string, { operationId: string; responses: Json }>>;
    components: { schemas: Record<string, Json> };
  };
  const out: NumberField[] = [];
  const walk = (node: unknown, at: string, name: string, seen: readonly string[]) => {
    if (!node || typeof node !== 'object') return;
    const s = node as Json;
    if (typeof s.$ref === 'string') {
      const ref = s.$ref.split('/').pop()!;
      if (!seen.includes(ref)) walk(doc.components.schemas[ref], at, name, [...seen, ref]);
      return;
    }
    const types = [s.type].flat().filter((t) => typeof t === 'string');
    if (types.includes('number') || types.includes('integer'))
      out.push({ at, name, types, within: seen.at(-1) });
    for (const [key, v] of Object.entries((s.properties as Json) ?? {}))
      walk(v, `${at}.${key}`, key, seen);
    walk(s.items, `${at}[]`, name, seen);
    walk(s.additionalProperties, `${at}{}`, name, seen);
    for (const k of ['anyOf', 'oneOf', 'allOf'])
      for (const v of (s[k] as unknown[]) ?? []) walk(v, at, name, seen);
  };
  for (const methods of Object.values(doc.paths))
    for (const op of Object.values(methods))
      for (const [status, res] of Object.entries(op.responses)) {
        const content = ((res as Json).content ?? {}) as Record<string, Json>;
        for (const c of Object.values(content))
          walk(c.schema, `${op.operationId} ${status}`, '', []);
      }
  return out;
}

const DOCS = ['openapi.json', 'admin-openapi.json'];
/** Words that would name an amount of money. */
const MONEY =
  /paise|rupee|inr|amount|balance|salary|income|spen[dt]|saved|saving|target|price|cost|budget|premium|emi|roll(?!s)|fund|total|value/i;

/** Number fields with a money-like name that are not money, and what they are. */
const NOT_MONEY: Record<string, string> = {
  balance: 'coins',
  coinBalance: 'coins',
  priceCoins: 'coins',
  salaryDay: 'a day of the month',
  nextSalaryDay: 'a day of the month',
  daysToSalary: 'days',
  spends: 'a count of entries',
  spendsNeeded: 'a count of entries',
  noSpendDays: 'a count of days',
  noSpendDaysLastCycle: 'a count of days',
  total: 'a count',
};
/** A quiz answer is `{ status, value }`; the schema's name says what the value is. */
const PAISE_ANSWER = 'AnswerPaise';
const AGE_ANSWER = 'AnswerAge';

/** Numbers that need not be whole, and what they are. */
const NOT_WHOLE: Record<string, string> = {
  milestonesReached: 'fixed values 25, 50, 75 and 100',
  milestonesCrossed: 'fixed values 25, 50, 75 and 100',
  values: 'live config values',
  default: 'a config setting’s default',
  min: 'a config setting’s limit',
  max: 'a config setting’s limit',
  from: 'a config setting before a change',
  to: 'a config setting after a change',
};

describe.each(DOCS)('%s: every response', (file) => {
  const fields = numberFields(file);

  it('has number fields to check', () => {
    expect(fields.length).toBeGreaterThan(20);
  });

  it('gives money as a whole number of paise', () => {
    const wrong = fields.filter(
      (f) => (/paise$/i.test(f.name) || f.within === PAISE_ANSWER) && !f.types.includes('integer'),
    );
    expect(wrong).toEqual([]);
  });

  it('names every amount of money ...Paise', () => {
    const wrong = fields.filter(
      (f) =>
        MONEY.test(f.name) &&
        !f.name.endsWith('Paise') &&
        !(f.name in NOT_MONEY) &&
        !(f.name in NOT_WHOLE) &&
        f.within !== PAISE_ANSWER &&
        f.within !== AGE_ANSWER,
    );
    expect(wrong).toEqual([]);
  });

  it('has no other number that need not be whole', () => {
    const wrong = fields.filter((f) => !f.types.includes('integer') && !(f.name in NOT_WHOLE));
    expect(wrong).toEqual([]);
  });
});

/** Float arithmetic in the api source. Each hit must be fixed, or explained here. */
const FLOAT = /\*\s*\d*\.\d|\/\s*100\b|\bparseFloat\b|\.toFixed\(/;
const EXPLAINED: Record<string, string> = {
  'modules/insights/pool.ts: strength: pct / 100,':
    'how strongly an insight applies, to pick one; not money and never sent',
};

it('the api source has no float arithmetic on money', () => {
  const src = new URL('../../src/', import.meta.url);
  const hits = readdirSync(src, { recursive: true, encoding: 'utf8' })
    // The load-test data generator never runs in the api.
    .filter((f) => f.endsWith('.ts') && !f.startsWith('modules/loadtest/'))
    .flatMap((f) =>
      readFileSync(new URL(f, src), 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => !/^(\/\/|\/?\*)/.test(line) && FLOAT.test(line))
        .map((line) => `${f}: ${line}`),
    );
  expect(hits).toEqual(Object.keys(EXPLAINED));
});
