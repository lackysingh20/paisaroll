/**
 * What a screen shows once its data is in: the skeleton fades out on top as the content fades in, over
 * `short` (motion-haptics.md §5). Reduce Motion: instant. Content that needed no loading just appears.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Skeleton } from './Skeleton';
import { useMotionValue } from './useMotionValue';

/** "Loading", translated: what every `Loaded` below says while its skeleton shows (components.md §32). */
export const LoadingLabel = createContext<string | null>(null);

export interface LoadedProps {
  /** The skeleton while loading, else null. The children are not mounted while it is given. */
  skeleton: ReactNode;
  children: ReactNode;
  /** Between the children; the default is the Screen's own. */
  gap?: number;
  /** Takes the height left, for a whole Screen or content that does. */
  fill?: boolean;
}

export function Loaded({ skeleton, children, gap = 24, fill = false }: LoadedProps) {
  const loading = skeleton !== null;
  const label = useContext(LoadingLabel);
  const [shown, setShown] = useState({ loading, skeleton, turn: 0 });
  if (loading !== shown.loading)
    setShown({
      loading,
      // Kept while it fades out.
      skeleton: loading ? skeleton : shown.skeleton,
      turn: loading ? shown.turn : shown.turn + 1,
    });
  const { turn } = shown;
  const progress = useMotionValue(turn, {
    duration: 'short',
    easing: 'standard',
    onEnd: () => setShown((s) => (s.loading ? s : { ...s, skeleton: null })),
  });
  // Each turn runs from turn - 1 to turn, so the content is already hidden in its first frame.
  const across = (from: number, to: number) =>
    progress.interpolate({
      inputRange: [turn - 1, turn],
      outputRange: [from, to],
      extrapolate: 'clamp',
    });
  const old = loading ? skeleton : shown.skeleton;
  return (
    <View style={fill && styles.fill}>
      {loading ? null : (
        <Animated.View
          testID="loaded-content"
          style={[fill && styles.fill, { gap, opacity: across(0, 1) }]}
        >
          {children}
        </Animated.View>
      )}
      {old !== null ? (
        <Animated.View
          testID="loaded-skeleton"
          pointerEvents={loading ? 'auto' : 'none'}
          accessibilityElementsHidden={!loading}
          importantForAccessibility={loading ? 'auto' : 'no-hide-descendants'}
          style={[
            fill && styles.fill,
            !loading && [styles.leaving, fill && styles.leavingFill, { opacity: across(1, 0) }],
          ]}
        >
          {label !== null && loading ? (
            <Skeleton accessibilityLabel={label} style={fill && styles.fill}>
              {old}
            </Skeleton>
          ) : (
            old
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  leaving: { position: 'absolute', top: 0, left: 0, right: 0 },
  leavingFill: { bottom: 0 },
});
