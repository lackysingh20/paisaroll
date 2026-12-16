/**
 * The Home bridge card's words (PRD §6.2 row 7; components.md §20): identity name, the obstacle line
 * and "Next: …", from the latest assessment, with the reveal's copy. The skip path (no quiz) gets
 * the no-quiz stage and the "unplanned" obstacle (D2). Words only: no plank count, no score.
 */
import { IDENTITIES, type AssessmentResult } from '@paisaroll/engine';
import type { TFunction } from 'i18next';

import type { components } from '@/core/api';
import type { BridgeStage } from '@/features/bridge/BridgeScene';
import { milestoneLines, missingLine } from '@/features/reveal/model/copy';

export type ApiAssessment = components['schemas']['Assessment'];

export interface BridgeCard {
  stage: BridgeStage;
  /** "The Grinder"; null on the skip path. */
  identity: string | null;
  obstacle: string;
  next: { text: string; label: string } | null;
  a11yLabel: string;
}

export function bridgeCard(t: TFunction<'reveal'>, a: ApiAssessment | null): BridgeCard {
  if (!a) {
    const obstacle = t('missing.unplanned');
    return { stage: 'no_quiz', identity: null, obstacle, next: null, a11yLabel: obstacle };
  }
  // The contract's Assessment carries every field of the engine's public result (same engine).
  const result = a as unknown as AssessmentResult;
  const identity = IDENTITIES[a.identity].name;
  const next = milestoneLines(t, result).line;
  return {
    stage: a.bridge.stage,
    identity,
    obstacle: missingLine(t, result),
    next,
    a11yLabel: `${t('identity.heading', { identity })}. ${next.label}`,
  };
}
