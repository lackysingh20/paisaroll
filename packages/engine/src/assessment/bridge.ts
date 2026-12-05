/**
 * Bridge story (PR-Bridge). The identity decides the stage; the highest-priority real gap decides the
 * obstacle. Planks are storytelling, never a visible score: plank counts live in `bridge-scene.ts`,
 * which only the scene renderer imports. Rules follow paisaroll.com levelquiz.js `obstacleOf`.
 */
import type { AssessmentConfig, IdentityKey } from './config';
import type { Facts } from './facts';
import type { Step } from './steps';

export type BridgeStage = 'no_quiz' | IdentityKey;

/** PR-Bridge §2 priority order, plus 'unplanned' (no confirmed gap; same story as no quiz). */
export type ObstacleKey =
  | 'deficit'
  | 'essentials'
  | 'debt'
  | 'health'
  | 'term'
  | 'emergency'
  | 'investing'
  | 'lifestyle'
  | 'unplanned';

export interface BridgeState {
  stage: BridgeStage;
  /** null: The High Roller crosses the bridge. */
  obstacle: ObstacleKey | null;
}

/** Didn't take the quiz: "Spends money without a clear monthly plan" (PR-Bridge §1). */
export const NO_QUIZ_BRIDGE: BridgeState = { stage: 'no_quiz', obstacle: 'unplanned' };

/**
 * First applicable obstacle in priority order. "Not sure" answers never trigger a scene, and
 * necessary expenses are not automatically money leaks (PR-Bridge §3).
 */
export function bridgeState(
  identity: IdentityKey,
  steps: Step[],
  f: Facts,
  cfg: AssessmentConfig,
): BridgeState {
  return { stage: identity, obstacle: identity === 'high_roller' ? null : obstacle(steps, f, cfg) };
}

function obstacle(steps: Step[], f: Facts, cfg: AssessmentConfig): ObstacleKey {
  const { S, plan } = f;
  if (S !== null && f.spend > S) return 'deficit';
  if (steps.some((x) => x.key === 'essentials' && x.amount !== null)) return 'essentials';
  // PROPOSED threshold (Q2): EMIs above 30% of salary.
  if (S !== null && f.emi !== null && f.emi * 10_000 > cfg.bridge.debtShareBps * S) return 'debt';
  if (f.self === 'no' || f.fam === 'no') return 'health';
  if (f.term === 'no') return 'term';
  if (S !== null && f.E !== null && f.E < plan.emergencyTarget) return 'emergency';
  // Investing and lifestyle compare against the plan, which needs a known salary.
  if (S !== null && f.I !== null && f.I < plan.investment) return 'investing';
  // PROPOSED (Q2): lifestyle above the plan's lifestyle amount.
  if (S !== null && f.lifestyle !== null && f.lifestyle > plan.lifestyle) return 'lifestyle';
  return 'unplanned';
}
