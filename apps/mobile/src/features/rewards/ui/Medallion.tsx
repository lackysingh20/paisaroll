/**
 * Badge medallion (components.md §26; art-direction.md §4.4): the badge's own drawing, in colour
 * when earned and in grey with a lock until then.
 * One earned while it's on screen scales from 0.8 and fades in (motion-haptics.md §5; Reduce Motion:
 * fades only).
 */
import { BadgeArt, useMotionValue, useReduceMotion } from '@paisaroll/ui';
import { useState } from 'react';
import { Animated } from 'react-native';

import type { BadgeKey } from '../model/rewards';

export function Medallion({
  badge = 'goal_achiever',
  earned,
  size = 56,
}: {
  /** The app always says which; the motion tests don't need to. */
  badge?: BadgeKey;
  earned: boolean;
  size?: 56 | 96;
}) {
  const reduceMotion = useReduceMotion();
  // `turn` 1: it was locked when it mounted, and has been earned since.
  const [first] = useState(earned);
  const turn = earned && !first ? 1 : 0;
  const entering = useMotionValue(turn, {
    duration: 'medium',
    easing: 'emphasizedDecelerate',
    reduced: { duration: 'short', easing: 'emphasizedDecelerate' },
  });
  const from = (value: number) =>
    turn ? entering.interpolate({ inputRange: [0, 1], outputRange: [value, 1] }) : 1;
  return (
    <Animated.View
      testID="medallion"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        opacity: from(0),
        transform: [{ scale: from(reduceMotion ? 1 : 0.8) }],
      }}
    >
      <BadgeArt badge={badge} earned={earned} size={size} />
    </Animated.View>
  );
}
