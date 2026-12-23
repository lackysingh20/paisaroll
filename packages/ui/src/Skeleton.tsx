import { durations, easings, radii, type RadiusName } from '@paisaroll/design-tokens';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from './theme';
import { useAnnounce } from './useAnnounce';
import { useReduceMotion } from './useReduceMotion';

export interface SkeletonProps {
  /** Announced once, e.g. "Loading". Passed in so it is translated. */
  accessibilityLabel: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Placeholder layout for a first load. Screen readers hear one busy "Loading"; blocks are hidden. */
export function Skeleton({ accessibilityLabel, children, style }: SkeletonProps) {
  useAnnounce(accessibilityLabel);
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
      style={style}
    >
      {children}
    </View>
  );
}

export interface SkeletonBlockProps {
  width?: DimensionValue;
  height: number;
  radius?: RadiusName;
  /** Holds the block still, e.g. while its screen isn't focused. */
  paused?: boolean;
}

/** One block shaped like the content it stands for. Slow pulse; still under Reduce Motion or paused. */
export function SkeletonBlock({
  width = '100%',
  height,
  radius = 'sm',
  paused = false,
}: SkeletonBlockProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion || paused) {
      opacity.setValue(1);
      return;
    }
    const easing = Easing.bezier(...easings.standard);
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: durations.xlong,
          easing,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: durations.xlong,
          easing,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [reduceMotion, paused, opacity]);

  return (
    <Animated.View
      testID="skeleton-block"
      style={{ width, height, borderRadius: radii[radius], backgroundColor: colors.tint, opacity }}
    />
  );
}
