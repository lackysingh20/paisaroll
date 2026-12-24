import {
  dailyTarget,
  monthlyTarget,
  paise,
  percentOf,
  roundDivHalfUp,
  type LocalDate,
} from '@paisaroll/engine';
import { MAX_AMOUNT_PAISE } from '@paisaroll/contracts';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Paise stay whole (engine-spec §1.3). Every place the api divides, rounds, multiplies by a
 * fraction, or changes the type of a database number is listed here with the reason it can't lose a
 * paisa. A new one fails until it is listed, so someone has decided how it rounds.
 */
const SRC = new URL('../../src/', import.meta.url);
const PICK = 'how strongly an insight applies, only to pick one; not money, never stored or sent';
const EXPLAINED: Record<string, Record<string, string>> = {
  'modules/goals/service.ts': {
    'Math.ceil(gap / efMonthly)': 'whole months to the target: a part month counts as one',
  },
  'modules/insights/pool.ts': {
    '(f.biggestDay.spentPaise * spendDays) / spent': PICK,
    'Math.abs(vs.changeBps) / INSIGHT_POLICY.categoryJumpBps': PICK,
    'changeBps / INSIGHT_POLICY.categoryJumpBps': PICK,
    'n / x.noSpendLastCycle': PICK,
    'pct / 100': PICK,
    'work.tenths / 10': PICK,
  },
};
/** Seconds, minutes and days, which are not money. */
const TIME =
  /getTime\(\)|performance\.now|seconds\b|\bms\b|Ms\b|_MS\b|_000\b|\bminutes\b|\bslot\b|daysBetween/i;

const ROUNDERS = new Set(['round', 'floor', 'ceil', 'trunc', 'fround']);

/** `file: expression` for each division, rounding call, fractional factor and parseFloat. */
function arithmetic(file: string): string[] {
  const text = readFileSync(new URL(file, SRC), 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  const isFraction = (n: ts.Node) => ts.isNumericLiteral(n) && !Number.isInteger(Number(n.text));
  const visit = (n: ts.Node) => {
    let hit = false;
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      hit =
        op === ts.SyntaxKind.SlashToken ||
        op === ts.SyntaxKind.SlashEqualsToken ||
        isFraction(n.left) ||
        isFraction(n.right);
    } else if (ts.isCallExpression(n)) {
      const f = n.expression;
      hit =
        (ts.isPropertyAccessExpression(f) &&
          ((f.expression.getText() === 'Math' && ROUNDERS.has(f.name.text)) ||
            f.name.text === 'toFixed')) ||
        /^(Number\.)?parseFloat$/.test(f.getText());
    }
    if (hit) out.push(n.getText().replace(/\s+/g, ' '));
    else ts.forEachChild(n, visit); // the outermost expression says it all
  };
  visit(source);
  return out;
}

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  // The load-test data generator never runs in the api.
  .filter((f) => f.endsWith('.ts') && !f.startsWith('modules/loadtest/'))
  .sort();

describe('the api source', () => {
  it('has no division or rounding that is not explained', () => {
    const found = Object.fromEntries(
      files
        .map((f) => [f, [...new Set(arithmetic(f))].filter((e) => !TIME.test(e)).sort()])
        .filter(([, hits]) => hits!.length),
    );
    const listed = Object.fromEntries(
      Object.entries(EXPLAINED).map(([f, hits]) => [f, Object.keys(hits).sort()]),
    );
    expect(found).toEqual(listed);
  });

  it('never squeezes an amount of money into a smaller or inexact database type', () => {
    const wrong = files.flatMap((f) =>
      [...readFileSync(new URL(f, SRC), 'utf8').matchAll(/sql(?:<[^>]*>)?`[^`]*`/g)]
        .map(([q]) => q)
        .filter((q) => /paise/i.test(q))
        .filter((q) =>
          /::\s*(int|integer|int4|real|float\d?|double)|\bavg\(|\bcast\(|\s\/\s/i.test(q),
        )
        .map((q) => `${f}: ${q}`),
    );
    expect(wrong).toEqual([]);
  });
});

/** The engine's money functions the api calls, against exact BigInt arithmetic, up to ₹10 crore. */
describe('the engine at the largest amounts', () => {
  const amounts = [
    0,
    1,
    49,
    50,
    99,
    100,
    101,
    3_333_333,
    99_999_999,
    100_000_000,
    499_999_999,
    500_000_000,
    MAX_AMOUNT_PAISE - 1,
    MAX_AMOUNT_PAISE,
  ];
  let seed = 42;
  const next = (max: number) => (seed = (seed * 48_271) % 2_147_483_647) % max;
  for (let i = 0; i < 500; i += 1)
    amounts.push((next(100_000) * 100_000 + next(100_000)) % (MAX_AMOUNT_PAISE + 1));
  const halfUp = (n: bigint, d: bigint) => (2n * n + d) / (2n * d);
  const ceilDiv = (n: bigint, d: bigint) => (n + d - 1n) / d;

  it('percentOf: a share, rounded half up', () => {
    for (const a of amounts)
      for (const bps of [1, 333, 500, 1_000, 1_500, 3_000, 9_999, 10_000])
        expect(BigInt(percentOf(paise(a), bps))).toBe(halfUp(BigInt(a) * BigInt(bps), 10_000n));
  });

  it('roundDivHalfUp: a change in basis points on a year of the largest amounts', () => {
    for (const a of amounts)
      for (const b of amounts.slice(1, 60)) {
        const n = a * 12 * 10_000;
        expect(Number.isSafeInteger(n)).toBe(true);
        expect(BigInt(roundDivHalfUp(n, b))).toBe(halfUp(BigInt(n), BigInt(b)));
      }
  });

  it('monthlyTarget and dailyTarget: up to the rupee, and to the nearest rupee', () => {
    const today = '2026-12-06' as LocalDate;
    for (const a of amounts)
      for (const [by, months] of [
        ['2027-01-06', 1n],
        ['2027-07-06', 7n],
        ['2036-12-06', 120n],
      ] as const) {
        const m = monthlyTarget({ target: paise(a), saved: paise(0), today, by: by as LocalDate });
        expect(BigInt(m)).toBe(ceilDiv(BigInt(a), months * 100n) * 100n);
        expect(BigInt(dailyTarget(m))).toBe(halfUp(BigInt(m), 3_000n) * 100n);
      }
  });
});
