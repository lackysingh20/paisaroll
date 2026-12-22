/**
 * A snowflake drawn with plain Views: three crossed arms with a small bar near each tip. PROPOSED,
 * until `ac_unit` is in the Material Symbols fonts (ADR 0311; request to WS3 in WS-8.md). Hidden
 * from screen readers: the text or label beside it says "Freeze used".
 */
import type { ColorName } from '@paisaroll/design-tokens';
import { useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

const ARMS = ['0deg', '60deg', '120deg'] as const;

export function Snowflake({ size, color }: { size: number; color: ColorName }) {
  const { colors } = useTheme();
  const backgroundColor = colors[color];
  const stroke = size / 10;
  const bar = { width: size / 4, height: stroke, borderRadius: stroke / 2, backgroundColor };
  return (
    <View
      testID="snowflake"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      {ARMS.map((rotate) => (
        <View key={rotate} style={[styles.arm, { transform: [{ rotate }] }]}>
          <View
            style={[styles.stem, { width: stroke, borderRadius: stroke / 2, backgroundColor }]}
          />
          <View style={bar} />
          <View style={bar} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  arm: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: '12%',
  },
  stem: { position: 'absolute', top: 0, bottom: 0 },
});
