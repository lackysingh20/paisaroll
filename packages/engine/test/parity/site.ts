/** Typed loaders for the vendored paisaroll.com scripts (test-only). See site/SOURCE.md. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export interface SiteReference {
  band: 'Below Affordable' | 'Affordable' | 'Comfortable' | 'Premium' | null;
  anchors: [number, number, number] | null;
  essentials: number | null;
  benchmarkAvailable: boolean;
  extrapolated: boolean;
  flags: string[];
}

export interface SiteIdentity {
  level: number;
  key: string;
  name: string;
  line: string;
}

export interface SiteStep {
  key: string;
  title: string;
  amount: number | null;
  reason: string;
  action: string;
}

export interface SiteResult {
  identity: SiteIdentity;
  provisional: boolean;
  capReason: string | null;
  plan: Record<string, number | boolean>;
  nextIdentity: SiteIdentity | null;
  nextMilestone: string;
  steps: SiteStep[];
  reference: SiteReference;
  _internal: {
    score: number;
    baseLevel: number;
    capKey: string | null;
    caps: { level: number; key: string }[];
    components: Record<string, { points: number; weight: number; status: string }>;
  };
}

export interface SiteEngine {
  reference(age: number, city: string | null, salary: number | null): SiteReference;
  calculate(input: unknown): SiteResult;
}

/** levelquiz.js state ("s"): rupees; efU / invU mark "Not sure". */
export interface SiteQuizState {
  age: number;
  city: string;
  salary: number;
  extra: number;
  home: number;
  daily: number;
  family: number;
  emi: number;
  life: number;
  self: 'yes' | 'no' | 'unknown';
  fam: 'yes' | 'no' | 'unknown' | 'na';
  term: 'yes' | 'no' | 'unknown' | 'na';
  premium: number;
  ef: number;
  efU: boolean;
  inv: number;
  invU: boolean;
  set: Record<string, boolean>;
}

export interface SiteQuiz {
  toInput(s: SiteQuizState): unknown;
  compute(s: SiteQuizState): { obstacle: string | null; key: string; provisional: boolean };
}

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export const site = createRequire(import.meta.url)('./site/identity-engine.cjs') as SiteEngine;

/** Runs levelquiz.js in a sandbox with no document: it exposes PRLevelQuiz and stops before the DOM. */
export const siteQuiz: SiteQuiz = (() => {
  const w: Record<string, unknown> = { PRIdentity: site };
  w.window = w;
  vm.runInContext(
    readFileSync(here('./site/levelquiz.js'), 'utf8'),
    vm.createContext({ window: w }),
  );
  return w.PRLevelQuiz as SiteQuiz;
})();
