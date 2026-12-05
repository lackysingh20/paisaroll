import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fixtures from './site/quiz-results.json';
import { assess } from '../../src/assessment';
import { answersOfState, expectParity } from './compare';
import type { SiteQuizState, SiteResult } from './site';

const sha = (p: string) =>
  createHash('sha256')
    .update(readFileSync(new URL(p, import.meta.url)))
    .digest('hex');

describe('parity with paisaroll.com: recorded quiz results', () => {
  it('were recorded from the vendored site scripts', () => {
    expect(fixtures.source['identity-engine.cjs']).toBe(sha('./site/identity-engine.cjs'));
    expect(fixtures.source['levelquiz.js']).toBe(sha('./site/levelquiz.js'));
    expect(fixtures.cases.length).toBeGreaterThanOrEqual(10);
  });

  it('cover every identity and every bridge obstacle', () => {
    const ids = new Set(fixtures.cases.map((c) => c.result.identity.key));
    const obs = new Set(fixtures.cases.map((c) => c.obstacle));
    expect([...ids].sort()).toEqual([
      'grinder',
      'high_roller',
      'money_master',
      'rookie',
      'strategist',
    ]);
    for (const o of [
      'deficit',
      'essentials',
      'debt',
      'health',
      'term',
      'emergency',
      'investing',
      'lifestyle',
      'unplanned',
      null,
    ]) {
      expect(obs.has(o as string | null), String(o)).toBe(true);
    }
  });

  it.each(fixtures.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const ours = assess(answersOfState(c.state as unknown as SiteQuizState));
    expectParity(ours, c.result as unknown as SiteResult, c.obstacle);
  });
});
