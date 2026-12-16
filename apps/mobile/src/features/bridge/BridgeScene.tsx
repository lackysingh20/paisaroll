/**
 * BridgeScene, placeholder variant (components.md §20; art-direction.md §13): flat token planks until
 * the Rive art arrives, behind the same props. The API sends only the stage; the plank count lives
 * here (Bridge §1) and is never shown or read out (Plan §3 rule 1). One image element with a
 * words-only label.
 */
import { radii } from '@paisaroll/design-tokens';
import { useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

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
  testID?: string;
}

export function BridgeScene({ stage, highlightNext = false, a11yLabel, testID }: BridgeSceneProps) {
  const { colors, scheme } = useTheme();
  const built = PLANKS[stage];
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
        return (
          <View
            key={i}
            testID={isBuilt ? 'plank-built' : isNext ? 'plank-next' : 'plank'}
            style={[
              styles.plank,
              { backgroundColor: isBuilt ? builtColour : colors.tint },
              isNext ? { borderWidth: 2, borderColor: colors.primary } : null,
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2, alignItems: 'flex-end', height: 24 },
  plank: { flex: 1, height: 16, borderRadius: radii.sm },
});
