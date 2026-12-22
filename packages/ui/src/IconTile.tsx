/** The leading tile of a row (brand-and-tokens.md §7, "Icon tiles"). Decorative: the row has text. */
import { radii } from '@paisaroll/design-tokens';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { useTheme } from './theme';

export function IconTile({ name, testID }: { name: IconName; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // `tint` is `surface.raised` in the dark theme.
      style={[styles.tile, { backgroundColor: colors.tint }]}
    >
      <Icon name={name} color="primary" />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
