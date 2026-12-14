/**
 * Ladder (components.md §19): the five money identities with the user's rung. No numbers anywhere,
 * on screen or in the label (Plan §3 rule 1). Horizontal by default; a vertical list at large text.
 * Rungs light up in order with a 70 ms stagger on the fresh reveal; Reduce Motion shows the final state.
 */
import { durations, easings } from '@paisaroll/design-tokens';
import { IDENTITIES, IDENTITY_KEYS, type IdentityKey } from '@paisaroll/engine';
import { Text, useTheme } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { REVEAL } from '../strings';

const HEIGHTS = [16, 26, 36, 46, 56] as const;
const STAGGER = 70;
/** Above this text size the rungs and names don't fit side by side. */
const VERTICAL_FONT_SCALE = 1.3;

export interface LadderProps {
  current: IdentityKey;
  animate: boolean;
}

export function Ladder({ current, animate }: LadderProps) {
  const { t } = useTranslation(REVEAL);
  const { colors, scheme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const at = IDENTITY_KEYS.indexOf(current);
  const [lit] = useState(() => IDENTITY_KEYS.map(() => new Animated.Value(animate ? 0 : 1)));

  useEffect(() => {
    if (!animate) return;
    Animated.stagger(
      STAGGER,
      lit.map((v) =>
        Animated.timing(v, {
          toValue: 1,
          duration: durations.medium,
          easing: Easing.bezier(...easings.standard),
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [animate, lit]);

  const label = t('ladder.a11y', {
    levels: IDENTITY_KEYS.map((k) =>
      k === current ? `${IDENTITIES[k].name}, ${t('ladder.hereA11y')}` : IDENTITIES[k].name,
    ).join(', '),
  });

  const rungColor = (i: number) =>
    i === at
      ? colors.primary
      : i < at
        ? scheme === 'dark'
          ? colors['text.3']
          : colors['surface.lavender']
        : colors.tint;
  const nameColor = (i: number) =>
    i === at ? (scheme === 'dark' ? 'ink' : 'primary.pressed') : i < at ? 'text.2' : 'text.3';

  const vertical = fontScale >= VERTICAL_FONT_SCALE;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={vertical ? styles.column : styles.row}
      testID="reveal-ladder"
    >
      {IDENTITY_KEYS.map((k, i) => (
        <View key={k} style={vertical ? styles.vItem : styles.hItem}>
          <View
            style={[
              vertical ? styles.vRung : { height: HEIGHTS[i], alignSelf: 'stretch' },
              styles.rung,
              { backgroundColor: colors.tint },
            ]}
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                styles.rung,
                { backgroundColor: rungColor(i), opacity: lit[i] },
              ]}
            />
          </View>
          <View style={vertical ? styles.vText : styles.hText}>
            <Text variant="caption" color={nameColor(i)} style={!vertical && styles.center}>
              {t(`ladder.short.${k}`)}
            </Text>
            {i === at ? (
              <Text variant="caption" color={nameColor(i)} style={!vertical && styles.center}>
                {t('ladder.here')}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  hItem: { flex: 1, gap: 6, justifyContent: 'flex-end' },
  hText: { minHeight: 32 },
  center: { textAlign: 'center' },
  column: { gap: 10 },
  vItem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vRung: { width: 24, height: 24 },
  vText: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  rung: { borderRadius: 6, overflow: 'hidden' },
});
