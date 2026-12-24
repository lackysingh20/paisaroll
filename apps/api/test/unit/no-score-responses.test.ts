/**
 * Lane R, area 6: no score at the api boundary (CLAUDE.md §6 rule 1; engine-spec §1.2 rule 5; api.md
 * rule 2). Walks every operation's response schema in both api documents, following `$ref`, and
 * refuses: a property named for a score, weight, threshold, rank, point, plank or numeric level; an
 * enum or const value with those words; a numeric property named like a level, tier, percentile or
 * rating; and any open map (`additionalProperties`) not reviewed below. The contracts package scans
 * property names across the whole document; this test reads responses only, and also reads values.
 * Real responses are read by test/support/no-score.ts in every integration test.
 */
import { readFileSync } from 'node:fs';
import { CONFIG_KEY_SPECS } from '@paisaroll/contracts/admin';
import { describe, expect, it } from 'vitest';
import { SCORE_NAME, scoreLike } from '../support/no-score';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

const FORBIDDEN_NAME = /score|weight|threshold|rank|plank|points|anchors|components/i;
const FORBIDDEN_VALUE = /score|weight|threshold|\brank|plank|\bpoints?\b|\blevel_?\d/i;
const NUMERIC_LEVEL_NAME = /level|tier|percentile|rating|grade(?!d)/i;

/**
 * Open maps in responses, each reviewed by lane R on 2026-12-23: what fills it, and why no score can.
 * A new open map fails this test until it is reviewed and added here.
 */
const REVIEWED_OPEN_MAPS: Record<string, string> = {
  'AppConfig.flags': 'feature flags (booleans) published by admin',
  'AppConfig.values': 'remote config published by admin; today only consent.<type>.version',
  'MoneyTypeCard.proof': "the user's own facts behind the proof line (amounts, shares, counts)",
  'Insight.values': "the user's own figures for the tile's copy (changeBps, category, n …)",
  'AdminConfigVersion.flags': 'admin console only',
  'AdminConfigVersion.values': 'admin console only',
};

/** Response fields that may hold a fraction, each with why no score can. */
const REVIEWED_FRACTIONS: Record<string, string> = {
  'AdminConfigKeySpec.min': 'admin console only: the smallest value a config key takes',
  'AdminConfigKeySpec.max': 'admin console only: the largest',
};

const load = (file: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url),
      'utf8',
    ),
  ) as Obj;

interface Finding {
  where: string;
  what: string;
}

/** Every finding in one operation's responses. */
function scan(doc: Obj, root: Json, where: string): Finding[] {
  const out: Finding[] = [];
  const schemas = ((doc.components as Obj)?.schemas ?? {}) as Obj;
  const seen = new Set<string>();

  const visit = (node: Json, owner: string) => {
    if (Array.isArray(node)) return node.forEach((n) => visit(n, owner));
    if (!node || typeof node !== 'object') return;
    if (typeof node.$ref === 'string') {
      const name = node.$ref.replace('#/components/schemas/', '');
      if (seen.has(name)) return;
      seen.add(name);
      return visit(schemas[name] ?? null, name);
    }
    for (const v of [...((node.enum as Json[]) ?? []), node.const ?? null])
      if (typeof v === 'string' && FORBIDDEN_VALUE.test(v))
        out.push({ where, what: `${owner}: value "${v}"` });
    const props = node.properties;
    if (props && typeof props === 'object' && !Array.isArray(props)) {
      for (const [name, schema] of Object.entries(props)) {
        const named = FORBIDDEN_NAME.test(name) || SCORE_NAME.test(name) || /^level$/i.test(name);
        if (named) out.push({ where, what: `${owner}.${name}` });
        const s = schema as Obj;
        const types = [s.type].flat();
        if (NUMERIC_LEVEL_NAME.test(name) && types.some((t) => t === 'integer' || t === 'number'))
          out.push({ where, what: `${owner}.${name}: numeric` });
        // Every figure is a whole number (paise, basis points, tenths); a fraction is an engine value.
        // A list of fixed whole numbers (goal milestones) is written with `enum` and stays.
        if (
          !named &&
          types.includes('number') &&
          !(s.enum as Json[] | undefined)?.every(Number.isInteger) &&
          !(`${owner}.${name}` in REVIEWED_FRACTIONS)
        )
          out.push({ where, what: `${owner}.${name}: may be a fraction` });
        const ap = s.additionalProperties;
        if (ap !== undefined && ap !== false && !(`${owner}.${name}` in REVIEWED_OPEN_MAPS))
          out.push({ where, what: `${owner}.${name}: open map not reviewed` });
        visit(schema, owner);
      }
    }
    const ap = node.additionalProperties;
    if (ap !== undefined && ap !== false && typeof ap === 'object') visit(ap, owner);
    for (const k of ['items', 'allOf', 'anyOf', 'oneOf', 'not', 'prefixItems'])
      if (node[k] !== undefined) visit(node[k]!, owner);
  };
  visit(root, '(inline)');
  return out;
}

function responses(doc: Obj) {
  const paths = doc.paths as Record<string, Record<string, Obj>>;
  return Object.entries(paths).flatMap(([path, item]) =>
    Object.entries(item).flatMap(([method, op]) =>
      Object.entries((op.responses ?? {}) as Record<string, Obj>).map(([status, r]) => ({
        where: `${method.toUpperCase()} ${path} ${status}`,
        schema: ((r.content as Obj)?.['application/json'] as Obj)?.schema ?? null,
      })),
    ),
  );
}

describe.each(['openapi.json', 'admin-openapi.json'])('%s: no score in any response', (file) => {
  const doc = load(file);
  const all = responses(doc);

  it('has responses to check', () => {
    expect(all.filter((r) => r.schema !== null).length).toBeGreaterThan(10);
  });

  it('no response schema names or carries a score, weight, threshold, rank or numeric level', () => {
    expect(all.flatMap((r) => scan(doc, r.schema, r.where))).toEqual([]);
  });
});

describe('AppConfig.values: what admin can publish to every phone', () => {
  // GET /config serves the values admin publishes, and admin can publish only the contract's key
  // specs (src/admin/config.ts checkAgainstSpecs). None may carry an engine score, weight or threshold.
  it('no config key names a score, weight, threshold, rank, level, floor or cap', () => {
    const bad = CONFIG_KEY_SPECS.map((s) => s.key).filter((k) =>
      /score|weight|threshold|rank|level|floor|cap\b|band|points/i.test(k),
    );
    expect(bad).toEqual([]);
  });
});

describe('the scanner itself', () => {
  it('reaches nested schemas of the real document: a field planted in Assessment.reasons[] is found', () => {
    const doc = load('openapi.json');
    const schemas = (doc.components as Obj).schemas as Obj;
    const reasons = ((schemas.Assessment as Obj).properties as Obj).reasons as Obj;
    ((reasons.items as Obj).properties as Obj).rankHint = { type: 'integer' };
    const found = responses(doc).flatMap((r) => scan(doc, r.schema, r.where));
    expect(found).toContainEqual({ where: 'GET /assessment 200', what: 'Assessment.rankHint' });
  });

  const doc: Obj = {
    components: {
      schemas: {
        A: { type: 'object', properties: { b: { $ref: '#/components/schemas/B' } } },
        B: { type: 'object', properties: { hiddenScore: { type: 'number' } } },
      },
    },
  };
  it('follows $ref into nested schemas', () => {
    expect(scan(doc, { $ref: '#/components/schemas/A' }, 'x')).toEqual([
      { where: 'x', what: 'B.hiddenScore' },
    ]);
  });
  it('reads enum values, numeric level names and unreviewed open maps', () => {
    const s = {
      type: 'object',
      properties: {
        sort: { enum: ['date', 'rank'] },
        tierIndex: { type: 'integer' },
        extra: { type: 'object', additionalProperties: { type: 'number' } },
      },
    };
    expect(scan({}, s, 'x').map((f) => f.what)).toEqual([
      '(inline): value "rank"',
      '(inline).tierIndex: numeric',
      '(inline).extra: open map not reviewed',
    ]);
  });
});

describe('the reader of real responses', () => {
  it.each([
    [{ a: [{ identityScore: 1 }] }, ['$.a[0].identityScore']],
    [{ pointsToNext: 3 }, ['$.pointsToNext']],
    [{ paiseToNext: 3 }, ['$.paiseToNext']],
    [{ untilNext: 3 }, ['$.untilNext']],
    [{ level: 'the_grinder' }, ['$.level']],
    [{ moneyLevel: 3 }, ['$.moneyLevel: 3 is a level number']],
    [{ tiers: [4] }, ['$.tiers[0]: 4 is a level number']],
    [{ values: { pct: 11.6 } }, ['$.values.pct: 11.6 is not a whole number']],
    [{ body: 'You have 12/20' }, ['$.body: "You have 12/20"']],
    [{ body: '12 of 20' }, ['$.body: "12 of 20"']],
    [{ body: 'Only 3 points to go' }, ['$.body: "Only 3 points to go"']],
    [{ body: 'Level 3' }, ['$.body: "Level 3"']],
  ])('refuses %j', (body, found) => {
    expect(scoreLike(body)).toEqual(found);
  });

  it('lets names, dates, amounts and counts through', () => {
    const fine = {
      identity: 'high_roller',
      levelChange: 'up',
      levelRiseAssessmentId: 'a',
      nextDueDate: '2027-01-20',
      nextIdentity: 'the_grinder',
      grade: 'A',
      cyclesLeft: 2,
      spentPaise: 2_000,
      note: '3 of 21 days',
    };
    expect(scoreLike(fine)).toEqual([]);
  });
});
