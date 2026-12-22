/**
 * An interim 3D object on a soft disc (`tint`, which is `surface.raised` in the dark theme), so it
 * reads on both themes. Decoration: the words beside it say everything, so screen readers skip it.
 * PROPOSED: the sizes. `state` is EmptyState's, for screens that build their own state.
 */
import { ArtImage, useTheme } from '@paisaroll/ui';
import { StyleSheet, View } from 'react-native';

import type { ArtSource } from './sources';

const SIZES = {
  tile: { disc: 40, object: 28 },
  state: { disc: 112, object: 80 },
  identity: { disc: 168, object: 120 },
} as const;

export function ArtObject({
  source,
  size = 'state',
}: {
  source: ArtSource;
  size?: keyof typeof SIZES;
}) {
  const { colors } = useTheme();
  const { disc, object } = SIZES[size];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        { width: disc, height: disc, borderRadius: disc / 2, backgroundColor: colors.tint },
      ]}
    >
      <ArtImage source={source} aspectRatio={1} width={object} testID="art" />
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center' },
});
