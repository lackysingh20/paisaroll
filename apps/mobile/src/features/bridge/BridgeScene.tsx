/**
 * BridgeScene, placeholder variant (components.md §20; art-direction.md §13): flat token planks until
 * the Rive art arrives, behind the same props. The API sends only the stage; the plank count lives
 * here (Bridge §1) and is never shown or read out (Plan §3 rule 1). One image element with a
 * words-only label.
 */
import { durations, easings, radii } from '@paisaroll/design-tokens';
import { useReduceMotion, useTheme } from '@paisaroll/ui';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

export type BridgeStage =
  'no_quiz' | 'rookie' | 'grinder' | 'strategist' | 'money_master' | 'high_roller';

/** Bridge §1 (components.md §20): planks built per stage, of 20. */
export const PLANKS: Record<BridgeStage, number> = {
  no_quiz: 8,
  rookie: 2,
  grinder: 8,
  strategist: 12,
  money_master: 16,
  high_roller: 20,
};
const TOTAL = 20;

export interface BridgeSceneProps {
  stage: BridgeStage;
  /** Gentle highlight on the next plank (ignored when across). */
  highlightNext?: boolean;
  /** Words only, e.g. "You're The Grinder. Next: build your emergency fund." */
  a11yLabel: string;
  /** P-LevelUp: the planks from this stage to `stage` build one by one (plan §5.5, `xlong`). */
  from?: BridgeStage;
  testID?: string;
}

export function BridgeScene({
  stage,
  highlightNext = false,
  a11yLabel,
  from,
  testID,
}: BridgeSceneProps) {
  const { colors, scheme } = useTheme();
  const reduceMotion = useReduceMotion();
  const built = PLANKS[stage];
  const start = from ? Math.min(PLANKS[from], built) : built;
  const [grow] = useState(() => new Animated.Value(start < built ? 0 : 1));

  useEffect(() => {
    if (start >= built) return;
    Animated.timing(grow, {
      toValue: 1,
      duration: durations.xlong,
      easing: Easing.bezier(...easings.emphasizedDecelerate),
      useNativeDriver: true,
    }).start();
  }, [start, built, grow]);

  /** New planks fade in one after another; with Reduce Motion they fade in together. */
  const opacityOf = (i: number) => {
    if (reduceMotion) return grow;
    const n = built - start;
    const k = i - start;
    return grow.interpolate({
      inputRange: [k / n, (k + 1) / n],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    });
  };
  // In dark, `surface.lavender` and `tint` are the same colour, so built planks use `primary`
  // (PROPOSED, placeholder only).
  const builtColour = scheme === 'dark' ? colors.primary : colors['surface.lavender'];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={a11yLabel}
      style={styles.row}
      testID={testID}
    >
      {Array.from({ length: TOTAL }, (_, i) => {
        const isBuilt = i < built;
        const isNext = highlightNext && i === built && built < TOTAL;
        const isNew = isBuilt && i >= start;
        return (
          <View key={i} style={[styles.plank, { backgroundColor: colors.tint }]}>
            <Animated.View
              testID={
                isBuilt ? (isNew ? 'plank-new' : 'plank-built') : isNext ? 'plank-next' : 'plank'
              }
              style={[
                StyleSheet.absoluteFill,
                styles.plankFill,
                { backgroundColor: isBuilt ? builtColour : colors.tint },
                isNew ? { opacity: opacityOf(i) } : null,
                isNext ? { borderWidth: 2, borderColor: colors.primary } : null,
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2, alignItems: 'flex-end', height: 24 },
  plank: { flex: 1, height: 16, borderRadius: radii.sm },
  plankFill: { borderRadius: radii.sm },
});
