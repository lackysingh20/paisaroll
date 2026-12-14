import { describe, expect, it } from 'vitest';
import { assertNoScoreNames } from './helpers';

describe('no-score recorder (testing §2.2; product rule 1)', () => {
  it('fails on a forbidden name at any depth and passes clean bodies', () => {
    for (const leak of [
      { score: 1 },
      { plan: { lines: [{ weightPct: 3 }] } },
      { identity: { level: 2 } },
      [{ thresholds: [] }],
      { rankInCity: 4 },
      { plankScore: 1 },
      { points: 9 },
    ]) {
      expect(() => assertNoScoreNames(leak)).toThrow(/response has/);
    }
    expect(() =>
      assertNoScoreNames({ identity: 'grinder', plan: { rollPaise: 1 }, levels: null }),
    ).not.toThrow();
  });
});
