/**
 * The picture of an empty, offline or error state until the art (A5) arrives: a 48 icon in a
 * circle with the IconTile's colours. PROPOSED: the 80 circle.
 */
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { useTheme } from './theme';

const CIRCLE = 80;

export function StateIcon({ name }: { name: IconName }) {
  const { colors } = useTheme();
  return (
    <View
      testID="state-icon"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // `tint` is `surface.raised` in the dark theme.
      style={[styles.circle, { backgroundColor: colors.tint }]}
    >
      <Icon name={name} size={48} color="primary" />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
