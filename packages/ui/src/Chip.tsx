import { disabledOpacity, radii, touchTarget } from '@paisaroll/design-tokens';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from './haptics';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
}

export interface ChipGroupProps<T extends string> {
  /** The question the chips answer; read as the group's label. */
  label: string;
  options: readonly ChipOption<T>[];
  /** null until the user answers: no pre-selected option (Plan §5.2). */
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Each chip gets `<testID>-<value>`, for end-to-end tests. */
  testID?: string;
}

/** Single-select chips (radio semantics), e.g. Yes / No / Not sure. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  testID,
}: ChipGroupProps<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          selected={option.value === value}
          disabled={disabled}
          testID={testID ? `${testID}-${option.value}` : undefined}
          onPress={() => {
            if (option.value === value) return;
            haptic('selection');
            onChange(option.value);
          }}
        />
      ))}
    </View>
  );
}

const CHIP_HEIGHT = 40;
const HIT_SLOP = (touchTarget - CHIP_HEIGHT) / 2;

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID?: string | undefined;
}

function Chip({ label, selected, onPress, disabled, testID }: ChipProps) {
  const { colors, scheme } = useTheme();
  const isDisabled = disabled === true;
  const restFill = scheme === 'dark' ? colors['surface.cool'] : colors.bg;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      testID={testID}
      accessibilityState={{ checked: selected, disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={{ top: HIT_SLOP, bottom: HIT_SLOP }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : {
              backgroundColor: pressed ? colors.tint : restFill,
              borderColor: colors['border.control'],
            },
        isDisabled && styles.disabled,
      ]}
    >
      {selected && (
        // A check, so the selected state isn't shown by fill colour alone (WCAG 1.4.1).
        <SymbolView
          name={{ ios: 'checkmark', android: 'check' }}
          size={16}
          tintColor={colors.onPrimary}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      )}
      <Text variant="callout" color={selected ? 'onPrimary' : 'ink'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: CHIP_HEIGHT,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  disabled: { opacity: disabledOpacity },
});
