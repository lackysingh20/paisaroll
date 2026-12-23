import { disabledOpacity, radii, touchTarget } from '@paisaroll/design-tokens';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';
import { useOpener } from './returnFocus';
import { useFocusRing } from './useFocusRing';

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
  const { focus, ring } = useFocusRing();
  const opener = useOpener(() => onChange(!checked));
  return (
    <Pressable
      {...focus}
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: isDisabled }}
      disabled={isDisabled}
      {...opener.props}
      style={[styles.row, isDisabled && styles.disabled, ring]}
    >
      <View
        style={[
          styles.box,
          checked
            ? { backgroundColor: colors.primary, borderColor: colors.primary }
            : { borderColor: error ? colors.error : colors['border.control'] },
        ]}
      >
        {checked && <Icon name="check" size={16} color="onPrimary" />}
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
