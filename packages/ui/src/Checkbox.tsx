import { disabledOpacity, radii, touchTarget } from '@paisaroll/design-tokens';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

export interface CheckboxProps {
  /** States exactly what is agreed. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** A required box left unticked on submit. */
  error?: boolean;
  disabled?: boolean;
  testID?: string;
}

const BOX = 24;

/** One purpose per box; never pre-ticked by the caller (DPDP s.6). The whole row toggles. */
export function Checkbox({ label, checked, onChange, error, disabled, testID }: CheckboxProps) {
  const { colors } = useTheme();
  const isDisabled = disabled === true;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={() => onChange(!checked)}
      style={[styles.row, isDisabled && styles.disabled]}
    >
      <View
        style={[
          styles.box,
          checked
            ? { backgroundColor: colors.primary, borderColor: colors.primary }
            : { borderColor: error ? colors.error : colors['border.control'] },
        ]}
      >
        {checked && (
          <SymbolView
            name={{ ios: 'checkmark', android: 'check' }}
            size={16}
            tintColor={colors.onPrimary}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        )}
      </View>
      <Text variant="body" style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: radii.xs,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
  disabled: { opacity: disabledOpacity },
});
