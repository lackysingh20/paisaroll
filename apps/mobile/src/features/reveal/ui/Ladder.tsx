/**
 * Ladder (components.md §19; direction-ac.md §3.5): the five money identities, one per row, with a
 * ring filled up to the user's. No numbers anywhere, on screen or in a label (Plan §3 rule 1).
 * Rows light up in order with a 70 ms stagger on the fresh reveal; Reduce Motion shows the final state.
 * A row opens that identity's name and tagline, and never what a level needs (CL 98, Q38).
 */
import { durations, easings, touchTarget } from '@paisaroll/design-tokens';
import { IDENTITIES, IDENTITY_KEYS, type IdentityKey } from '@paisaroll/engine';
import { BottomSheet, Button, Text, useTheme, Pressable } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { REVEAL } from '../strings';

const STAGGER = 70;
const RING = 24;

export interface LadderProps {
  current: IdentityKey;
  animate: boolean;
}

export function Ladder({ current, animate }: LadderProps) {
  const { t } = useTranslation(REVEAL);
  const { colors, scheme } = useTheme();
  const at = IDENTITY_KEYS.indexOf(current);
  const [lit] = useState(() => IDENTITY_KEYS.map(() => new Animated.Value(animate ? 0 : 1)));
  /** `key` stays while the sheet slides away. */
  const [sheet, setSheet] = useState({ key: current, open: false });
  const close = () => setSheet((s) => ({ ...s, open: false }));

  useEffect(() => {
    if (!animate) return lit.forEach((v) => v.setValue(1));
    const run = Animated.stagger(
      STAGGER,
      lit.map((v) =>
        Animated.timing(v, {
          toValue: 1,
          duration: durations.medium,
          easing: Easing.bezier(...easings.standard),
          useNativeDriver: true,
        }),
      ),
    );
    run.start();
    return () => run.stop();
  }, [animate, lit]);

  const spoken = (k: IdentityKey) =>
    k === current ? `${IDENTITIES[k].name}, ${t('ladder.hereA11y')}` : IDENTITIES[k].name;
  const nameColor = (i: number) =>
    i === at ? (scheme === 'dark' ? 'ink' : 'primary.pressed') : i < at ? 'text.2' : 'text.3';

  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={t('ladder.a11y', { levels: IDENTITY_KEYS.map(spoken).join(', ') })}
      testID="reveal-ladder"
    >
      {IDENTITY_KEYS.map((k, i) => (
        <Pressable
          key={k}
          accessibilityRole="button"
          accessibilityLabel={spoken(k)}
          onPress={() => setSheet({ key: k, open: true })}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          testID={`ladder-name-${k}`}
        >
          <View style={styles.ring} testID="ladder-ring">
            <Ring color={colors['border.control']} width={2} />
            {i <= at ? (
              <Animated.View
                style={[StyleSheet.absoluteFill, { opacity: lit[i] }]}
                testID="ladder-lit"
              >
                <Ring color={i === at ? colors.primary : colors['primary.light']} width={6} />
              </Animated.View>
            ) : null}
          </View>
          <Text variant="callout" color={nameColor(i)}>
            {t(`ladder.short.${k}`)}
          </Text>
          {i === at ? (
            <Text variant="caption" color={nameColor(i)}>
              {t('ladder.here')}
            </Text>
          ) : null}
        </Pressable>
      ))}
      <BottomSheet visible={sheet.open} onClose={close} testID="ladder-sheet">
        <Text variant="title2" accessibilityRole="header">
          {IDENTITIES[sheet.key].name}
        </Text>
        <Text variant="body">{IDENTITIES[sheet.key].line}</Text>
        <Button
          variant="secondary"
          label={t('howCalc.close')}
          onPress={close}
          testID="ladder-sheet-close"
        />
      </BottomSheet>
    </View>
  );
}

/** PROPOSED: filled is a thick band, outlined a thin one, so the two differ by more than colour. */
function Ring({ color, width }: { color: string; width: number }) {
  return (
    <Svg width={RING} height={RING}>
      <Circle
        cx={RING / 2}
        cy={RING / 2}
        r={(RING - width) / 2 - 1}
        fill="none"
        stroke={color}
        strokeWidth={width}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
  },
  ring: { width: RING, height: RING },
  pressed: { opacity: 0.6 },
});
