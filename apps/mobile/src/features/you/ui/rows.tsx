/**
 * ListRow and a switch row for the You screens (components.md §9–§10; not in packages/ui yet,
 * request to WS3). Rows are 48dp or taller; the whole row is one element, so a tap anywhere works
 * and screen readers read one label.
 */
import { disabledOpacity, touchTarget } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

export function NavRow({
  label,
  value,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  value?: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors['border.subtle'] },
        pressed ? { backgroundColor: colors.tint } : null,
        disabled ? styles.disabled : null,
      ]}
      testID={testID}
    >
      <View style={styles.flex} importantForAccessibility="no-hide-descendants">
        <Text variant="body">{label}</Text>
        {value ? (
          <Text variant="subhead" color="text.2">
            {value}
          </Text>
        ) : null}
      </View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right' }}
        size={16}
        tintColor={colors['text.3']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

/** A row that only shows information, e.g. Appearance "Follows your phone". */
export function InfoRow({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[styles.row, { borderBottomColor: colors['border.subtle'] }]}
      testID={testID}
    >
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      <Text variant="body" color="text.2">
        {value}
      </Text>
    </View>
  );
}

export function SwitchRow({
  label,
  helper,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  helper?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={helper ? `${label}. ${helper}` : label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[
        styles.row,
        { borderBottomColor: colors['border.subtle'] },
        disabled ? styles.disabled : null,
      ]}
      testID={testID}
    >
      <View style={styles.flex} importantForAccessibility="no-hide-descendants">
        <Text variant="body">{label}</Text>
        {helper ? (
          <Text variant="subhead" color="text.2">
            {helper}
          </Text>
        ) : null}
      </View>
      <Switch
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: colors['border.control'], true: colors.primary }}
      />
    </Pressable>
  );
}

export function SectionHeader({ title }: { title: string }) {
  return (
    <Text variant="title3" accessibilityRole="header" style={styles.header}>
      {title}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
  disabled: { opacity: disabledOpacity },
  header: { marginTop: 8 },
});
