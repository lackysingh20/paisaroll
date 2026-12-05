/**
 * Public vs internal assessment types. The public result never carries the score, weights,
 * thresholds, points, ranks, plank counts or a numeric level (CLAUDE.md product rule 1). The guard at
 * the bottom makes adding such a field to the public type a compile error.
 */
import type { BenchmarkReference, ReferenceFlag } from '../benchmarks';
import type { Paise } from '../money';
import type { BridgeState } from './bridge';
import type { IdentityKey } from './config';
import type { Cap } from './identity';
import type { NextMilestone } from './milestone';
import type { ComponentKey, ScoreComponent } from './score';
import type { Step } from './steps';

export type AssessmentFlag =
  | ReferenceFlag
  | 'expenses_incomplete'
  | 'premium_unknown'
  | 'emergency_unknown'
  | 'investments_unknown'
  | 'extra_income_not_in_targets'
  | 'check_dependents';

export interface PublicPlan {
  /** Mandatory: home + daily + family + EMIs + premium. */
  essentials: Paise;
  emergency: Paise;
  lifestyle: Paise;
  roll: Paise;
  /** Investment capacity. Planned, never counted as done. */
  investment: Paise;
  deficit: Paise;
  emergencyTarget: Paise;
  rollCap: Paise;
  emergencyComplete: boolean;
  /** Shown separately; not in V1 targets. */
  extraIncome: Paise;
  /** Only when the caller passes the cycle's Roll spend. */
  rollClosing?: Paise;
  rollExcess?: Paise;
}

export interface AssessmentResult {
  identity: IdentityKey;
  /** Unknown answers or unsupported references: the identity is not confirmed yet. */
  provisional: boolean;
  /** The caps that set the identity, for the personalised explanation. */
  reasons: { cap: Cap['cap']; confirm: boolean }[];
  plan: PublicPlan;
  next: NextMilestone;
  steps: Step[];
  bridge: BridgeState;
  flags: AssessmentFlag[];
  benchmarkVersion: string;
}

/** Stored server-side (assessments table) for audit; never returned by the API. */
export interface AssessmentInternal {
  score: number;
  baseIdentity: IdentityKey;
  caps: Cap[];
  components: Record<ComponentKey, ScoreComponent>;
  reference: BenchmarkReference;
}

export interface Assessment {
  result: AssessmentResult;
  internal: AssessmentInternal;
}

// ---- compile-time leak guard ----
type Forbidden =
  | 'score'
  | 'scores'
  | 'weight'
  | 'weights'
  | 'threshold'
  | 'thresholds'
  | 'points'
  | 'level'
  | 'rank'
  | 'planks'
  | 'anchors'
  | 'components';
type DeepKeys<T> = T extends string | number | boolean | null | undefined
  ? never
  : T extends readonly (infer U)[]
    ? DeepKeys<U>
    : { [K in keyof T & string]-?: K | DeepKeys<T[K]> }[keyof T & string];
type Expect<T extends true> = T;
/** Fails to compile if any public key, at any depth, is a forbidden name. */
export type PublicResultCarriesNoScore = Expect<
  [Extract<DeepKeys<AssessmentResult>, Forbidden>] extends [never] ? true : false
>;
