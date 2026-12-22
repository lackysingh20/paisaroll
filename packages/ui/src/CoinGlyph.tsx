/**
 * The coin beside a coin balance or amount (art-direction.md §4.3, A11): lavender with a darker rim
 * and a four-point star. Nothing is written on it, least of all ₹: coins aren't money (BRD §13.1).
 * Always decorative: the words beside it say "coins".
 */
import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from './theme';
import { useMotionValue } from './useMotionValue';
import { useReduceMotion } from './useReduceMotion';

const STAR =
  'M12 5.5C12.7 9.7 14.3 11.3 18.5 12C14.3 12.7 12.7 14.3 12 18.5C11.3 14.3 9.7 12.7 5.5 12C9.7 11.3 11.3 9.7 12 5.5Z';

export interface CoinGlyphProps {
  size: 16 | 24 | 48;
  /** For a Toast that says coins were earned: one soft shine crosses the coin (CL 97). */
  shine?: boolean;
  testID?: string;
}

export function CoinGlyph({ size, shine = false, testID = 'coin-glyph' }: CoinGlyphProps) {
  const { colors, scheme } = useTheme();
  const reduceMotion = useReduceMotion();
  // PROPOSED: in dark `surface.lavender` is a grey, and `primary` is the lavender.
  const [face, rim, star] =
    scheme === 'dark'
      ? (['primary', 'onPrimary', 'onPrimary'] as const)
      : (['surface.lavender', 'primary.light', 'primary'] as const);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.coin, { width: size, height: size, borderRadius: size / 2 }]}
      testID={testID}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={11} fill={colors[face]} stroke={colors[rim]} strokeWidth={2} />
        <Path d={STAR} fill={colors[star]} />
      </Svg>
      {shine && !reduceMotion ? <Shine size={size} /> : null}
    </View>
  );
}

/** A soft slanted band that starts and ends outside the coin. */
function Shine({ size }: { size: number }) {
  const { colors } = useTheme();
  const across = useMotionValue(1, { from: 0, duration: 'medium', easing: 'standard' });
  const [translateX] = useState(() =>
    across.interpolate({ inputRange: [0, 1], outputRange: [-size, size * 1.35] }),
  );
  return (
    <Animated.View
      testID="coin-shine"
      style={[
        styles.shine,
        {
          width: size * 0.3,
          backgroundColor: colors['text.onInverse'],
          transform: [{ translateX }, { rotate: '20deg' }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  coin: { overflow: 'hidden' },
  shine: { position: 'absolute', top: '-20%', bottom: '-20%', left: 0, opacity: 0.55 },
});
