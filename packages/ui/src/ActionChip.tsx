/**
 * The chip of components.md §3 as one action: a tap does something and nothing stays selected, e.g.
 * an example or an amount that fills the field above.
 */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { useOpener } from './returnFocus';
import { useFocusRing } from './useFocusRing';

const HEIGHT = 40;
const HIT_SLOP = (touchTarget - HEIGHT) / 2;

export interface ActionChipProps {
  label: string;
  onPress: () => void;
  /** When the label has an amount: the same words, with the amount in words. */
  accessibilityLabel?: string;
  testID?: string;
}

export function ActionChip({ label, onPress, accessibilityLabel, testID }: ActionChipProps) {
  const { colors, scheme } = useTheme();
  const { focus, ring } = useFocusRing();
  const opener = useOpener(onPress);
  return (
    <Pressable
      {...focus}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      {...opener.props}
      hitSlop={{ top: HIT_SLOP, bottom: HIT_SLOP }}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: colors['border.control'],
          backgroundColor: pressed
            ? colors.tint
            : scheme === 'dark'
              ? colors['surface.cool']
              : colors.bg,
        },
        ring,
      ]}
      testID={testID}
    >
      <Text variant="callout">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: HEIGHT,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
});
