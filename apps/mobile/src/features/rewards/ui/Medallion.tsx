/**
 * Badge medallion (components.md §26): earned `surface.lavender` with an `ink` icon (dark: the
 * token resolves to `surface.raised`, with a `primary` ring); locked `tint` with a `text.3` lock.
 * One earned while it's on screen scales from 0.8 and fades in (motion-haptics.md §5; Reduce Motion:
 * fades only).
 * The badge art is not drawn yet (art-direction.md), so earned badges carry a generic medal symbol.
 */
import { useMotionValue, useReduceMotion, useTheme } from '@paisaroll/ui';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

export function Medallion({ earned, size = 56 }: { earned: boolean; size?: number }) {
  const { colors, scheme } = useTheme();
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
      style={[
        styles.root,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: earned ? colors['surface.lavender'] : colors.tint,
          borderColor: earned && scheme === 'dark' ? colors.primary : 'transparent',
          opacity: from(0),
          transform: [{ scale: from(reduceMotion ? 1 : 0.8) }],
        },
      ]}
    >
      <SymbolView
        name={
          earned
            ? { ios: 'medal.fill', android: 'military_tech' }
            : { ios: 'lock.fill', android: 'lock' }
        }
        size={size / 2}
        tintColor={earned ? colors.ink : colors['text.3']}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
