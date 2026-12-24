/**
 * ListRow and a switch row for the You screens (components.md §9–§10; not in packages/ui yet,
 * request to WS3). Rows are 48dp or taller; the whole row is one element, so a tap anywhere works
 * and screen readers read one label.
 */
import { disabledOpacity, touchTarget } from '@paisaroll/design-tokens';
import { Text, useTheme, Icon, IconTile, type IconName, useReflow, Pressable } from '@paisaroll/ui';
import { StyleSheet, Switch, View } from 'react-native';

/** The leading icon tile (components.md §11; interaction-pass YO1). Decorative: the row has words. */
export interface RowIcon {
  name: IconName;
  testID?: string;
}

const Lead = ({ icon }: { icon?: RowIcon }) =>
  icon ? <IconTile name={icon.name} testID={icon.testID} /> : null;

export function NavRow({
  label,
  value,
  valueA11y = value,
  icon,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  value?: string;
  /** What screen readers hear for `value` when it differs, e.g. a date in full. */
  valueA11y?: string;
  icon?: RowIcon;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={valueA11y ? `${label}, ${valueA11y}` : label}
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
      <Lead icon={icon} />
      <View style={styles.flex} importantForAccessibility="no-hide-descendants">
        <Text variant="body">{label}</Text>
        {value ? (
          <Text variant="subhead" color="text.2">
            {value}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron_right" size={16} color="text.3" />
    </Pressable>
  );
}

/** A row that only shows information, e.g. Appearance "Follows your phone". */
export function InfoRow({
  label,
  value,
  icon,
  testID,
}: {
  label: string;
  value: string;
  icon?: RowIcon;
  testID?: string;
}) {
  const { colors } = useTheme();
  const reflow = useReflow();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[styles.row, reflow.row, { borderBottomColor: colors['border.subtle'] }]}
      testID={testID}
    >
      <Lead icon={icon} />
      <Text variant="body" style={reflow.main}>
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
  helperA11y = helper,
  icon,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  helper?: string;
  /** What screen readers hear for `helper` when it differs, e.g. a date in full. */
  helperA11y?: string;
  icon?: RowIcon;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={helperA11y ? `${label}. ${helperA11y}` : label}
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
      <Lead icon={icon} />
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

/** PROPOSED: a small group heading on P-You (interaction-pass YO1). */
export function GroupHeader({ title }: { title: string }) {
  return (
    <Text variant="subhead" color="text.2" accessibilityRole="header" style={styles.group}>
      {title}
    </Text>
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
  group: { marginTop: 16 },
});
