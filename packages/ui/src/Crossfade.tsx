/**
 * A number that changed (₹ a day, coins, streak): the old one fades out as the new one fades in, over
 * `short`, and no value in between is ever shown (motion-haptics.md §5). Reduce Motion: instant.
 */
import { useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useMotionValue } from './useMotionValue';

export interface CrossfadeProps {
  /** The number shown; the fade runs when it changes, not when the words around it do. */
  value: number;
  children: ReactNode;
}

export function Crossfade({ value, children }: CrossfadeProps) {
  const [shown, setShown] = useState({
    value,
    node: children,
    old: null as ReactNode,
    turn: 0,
  });
  if (value !== shown.value)
    setShown({ value, node: children, old: shown.node, turn: shown.turn + 1 });
  const { old, turn } = shown;
  const progress = useMotionValue(turn, {
    duration: 'short',
    easing: 'standard',
    onEnd: () => setShown((s) => ({ ...s, old: null })),
  });
  // Each turn runs from turn - 1 to turn, so the new number is already hidden in its first frame.
  const across = (from: number, to: number) =>
    progress.interpolate({
      inputRange: [turn - 1, turn],
      outputRange: [from, to],
      extrapolate: 'clamp',
    });
  return (
    <View>
      <Animated.View style={{ opacity: across(0, 1) }}>{children}</Animated.View>
      {old !== null ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.old, { opacity: across(1, 0) }]}
        >
          {old}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Wider than any number, so a long old one doesn't wrap in a short new one's space.
  old: { position: 'absolute', top: 0, left: 0, width: 1000, flexDirection: 'row' },
});
