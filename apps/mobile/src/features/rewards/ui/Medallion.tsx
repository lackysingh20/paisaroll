/**
 * Badge medallion (components.md §26): earned `surface.lavender` with an `ink` icon (dark: the
 * token resolves to `surface.raised`, with a `primary` ring); locked `tint` with a `text.3` lock.
 * The badge art is not drawn yet (art-direction.md), so earned badges carry a generic medal symbol.
 */
import { useTheme } from '@paisaroll/ui';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

export function Medallion({ earned, size = 56 }: { earned: boolean; size?: number }) {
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
      <SymbolView
        name={
          earned
            ? { ios: 'medal.fill', android: 'military_tech' }
            : { ios: 'lock.fill', android: 'lock' }
        }
        size={size / 2}
        tintColor={earned ? colors.ink : colors['text.3']}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
