/**
 * The Home level card's words (PRD §6.2 row 7; components.md §20): identity, tagline, the obstacle line
 * and "Next: …", from the latest assessment, with the reveal's copy. The skip path (no quiz) gets
 * the no-quiz stage and the "unplanned" obstacle (D2). Words only: no plank count, no score.
 */
import { IDENTITIES, type BridgeStage, type ObstacleKey } from '@paisaroll/engine';
import type { TFunction } from 'i18next';

import { fromApi, type ApiAssessment } from '@/features/bridge/assessment';
import { milestoneLines, missingLine } from '@/features/reveal/model/copy';

export type { ApiAssessment };

export interface BridgeCard {
  stage: BridgeStage;
  /** "The Grinder"; null on the skip path. */
  identity: string | null;
  /** "You are The Grinder", and the identity's line; null on the skip path. */
  heading: string | null;
  tagline: string | null;
  obstacle: string;
  /** What that line is about, for its icon; null when nothing is in the way. */
  obstacleKey: ObstacleKey | null;
  next: { text: string; label: string } | null;
  /** "Not sure" answers: the Provisional chip and DIS-5 go with the identity (PRD §3.2). */
  provisional: boolean;
  a11yLabel: string;
}

export function bridgeCard(t: TFunction<'reveal'>, a: ApiAssessment | null): BridgeCard {
  if (!a) {
    const obstacle = t('missing.unplanned');
    return {
      stage: 'no_quiz',
      identity: null,
      heading: null,
      tagline: null,
      obstacle,
      obstacleKey: 'unplanned',
      next: null,
      provisional: false,
      a11yLabel: obstacle,
    };
  }
  const result = fromApi(a);
  const { name: identity, line: tagline } = IDENTITIES[a.identity];
  const heading = t('identity.heading', { identity });
  const next = milestoneLines(t, result).line;
  return {
    stage: a.bridge.stage,
    identity,
    heading,
    tagline,
    obstacle: missingLine(t, result),
    obstacleKey: result.bridge.obstacle,
    next,
    provisional: a.provisional,
    a11yLabel: a.provisional
      ? `${heading}. ${t('identity.provisional')}. ${next.label}`
      : `${heading}. ${next.label}`,
  };
}
