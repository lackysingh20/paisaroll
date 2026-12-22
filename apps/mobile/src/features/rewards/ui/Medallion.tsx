/**
 * Badge medallion (components.md §26): earned `surface.lavender` with an `ink` icon (dark: the
 * token resolves to `surface.raised`, with a `primary` ring); locked `tint` with a `text.3` lock.
 * The badge art is not drawn yet (art-direction.md), so earned badges carry a generic medal symbol.
 */
import { useTheme, Icon } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

export function Medallion({ earned, size = 56 }: { earned: boolean; size?: 56 | 96 }) {
  const { colors, scheme } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.root,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: earned ? colors['surface.lavender'] : colors.tint,
          borderColor: earned && scheme === 'dark' ? colors.primary : 'transparent',
        },
      ]}
    >
      <Icon
        name={earned ? 'military_tech' : 'lock'}
        size={size === 96 ? 48 : 24}
        color={earned ? 'ink' : 'text.3'}
        filled={earned}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
