/**
 * The mic's listening ring (motion-haptics.md §5; components.md §30): a soft pulse, `xlong` each way,
 * until listening stops. Reduce Motion: a still ring; the caller shows "Listening…" in words in both
 * modes. Wrap the round mic button in it. No screen has a mic yet (conflict-log 96).
 */
import { durations, easings, radii } from '@paisaroll/design-tokens';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useTheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

/** PROPOSED: how far the ring grows and fades at the pulse's peak; the docs say only "soft". */
const PEAK_SCALE = 1.15;
const PEAK_OPACITY = 0.4;

export function ListeningRing({
  listening,
  children,
}: {
  listening: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.root}>
      {listening ? <Ring /> : null}
      {children}
    </View>
  );
}

function Ring() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0);
      return;
    }
    const to = (toValue: number) =>
      Animated.timing(pulse, {
        toValue,
        duration: durations.xlong,
        easing: Easing.bezier(...easings.standard),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([to(1), to(0)]));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  const across = (peak: number) =>
    pulse.interpolate({ inputRange: [0, 1], outputRange: [1, peak] });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no"
      testID="listening-ring"
      style={[
        styles.ring,
        {
          borderColor: colors.primary,
          opacity: across(PEAK_OPACITY),
          transform: [{ scale: across(PEAK_SCALE) }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'flex-start' },
  ring: { ...StyleSheet.absoluteFill, borderWidth: 2, borderRadius: radii.pill },
});
