/**
 * Plank counts for the bridge scene (PR-Bridge §1). Render-only: import this in the scene renderer and
 * nowhere else. Never show plank counts as text ("12/20"); they are storytelling milestones, not scores.
 */
import type { BridgeStage } from './assessment/bridge';

export const BRIDGE_TOTAL_PLANKS = 20;

export const BRIDGE_PLANKS: Record<BridgeStage, number> = {
  no_quiz: 8,
  rookie: 2,
  grinder: 8,
  strategist: 12,
  money_master: 16,
  high_roller: 20,
};
