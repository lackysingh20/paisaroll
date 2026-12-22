/**
 * Ladder (components.md §19): the five money identities with the user's step. No numbers anywhere,
 * on screen or in the label (Plan §3 rule 1). The names stand under their steps, or in a list at
 * large text. Steps light up in order with a 70 ms stagger on the fresh reveal; Reduce Motion shows
 * the final state.
 * A name opens that identity's name and tagline, and never what a level needs (CL 98, Q38).
 */
import { durations, easings, touchTarget } from '@paisaroll/design-tokens';
import { IDENTITIES, IDENTITY_KEYS, type IdentityKey } from '@paisaroll/engine';
import { BottomSheet, Button, Text, useTheme } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { REVEAL } from '../strings';
import { FRONTS, LadderArt } from './LadderArt';

const STAGGER = 70;
/** Above this text size the names don't fit side by side. */
const VERTICAL_FONT_SCALE = 1.3;

export interface LadderProps {
  current: IdentityKey;
  animate: boolean;
}

export function Ladder({ current, animate }: LadderProps) {
  const { t } = useTranslation(REVEAL);
  const { scheme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const at = IDENTITY_KEYS.indexOf(current);
  const [lit] = useState(() => IDENTITY_KEYS.map(() => new Animated.Value(animate ? 0 : 1)));
  /** `key` stays while the sheet slides away. */
  const [sheet, setSheet] = useState({ key: current, open: false });
  const select = (key: IdentityKey) => setSheet({ key, open: true });
  const close = () => setSheet((s) => ({ ...s, open: false }));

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
  const nameColor = (i: number) =>
    i === at ? (scheme === 'dark' ? 'ink' : 'primary.pressed') : i < at ? 'text.2' : 'text.3';

  const vertical = fontScale >= VERTICAL_FONT_SCALE;

  return (
    <View style={styles.root}>
      <LadderArt current={current} lit={lit} label={label} onSelect={select} />
      <View style={vertical ? null : styles.row} testID="ladder-names">
        {IDENTITY_KEYS.map((k, i) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={
              i === at ? `${IDENTITIES[k].name}, ${t('ladder.hereA11y')}` : IDENTITIES[k].name
            }
            onPress={() => select(k)}
            style={({ pressed }) => [
              vertical ? styles.vName : styles.hName,
              pressed && styles.pressed,
            ]}
            testID={`ladder-name-${k}`}
          >
            <Text variant="caption" color={nameColor(i)} style={!vertical && styles.center}>
              {t(`ladder.short.${k}`)}
            </Text>
            {i === at ? (
              <Text variant="caption" color={nameColor(i)} style={!vertical && styles.center}>
                {t('ladder.here')}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
      <BottomSheet visible={sheet.open} onClose={close} testID="ladder-sheet">
        <Text variant="title2" accessibilityRole="header">
          {IDENTITIES[sheet.key].name}
        </Text>
        <Text variant="body">{IDENTITIES[sheet.key].line}</Text>
        <Button
          variant="secondary"
          label={t('ladder.close')}
          onPress={close}
          testID="ladder-sheet-close"
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  row: { flexDirection: 'row', width: FRONTS },
  hName: { flex: 1, minHeight: touchTarget },
  vName: {
    minHeight: touchTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
  },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
