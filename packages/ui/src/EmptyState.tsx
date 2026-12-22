import { StyleSheet, View } from 'react-native';

import { ArtImage, type ArtImageProps } from './ArtImage';
import { Button } from './Button';
import type { IconName } from './Icon';
import { StateIcon } from './StateIcon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface EmptyStateProps {
  /** Shown when there is no `art`. */
  icon?: IconName;
  /** A picture (art-direction.md A5), in place of the icon. Hidden from screen readers. */
  art?: ArtImageProps['source'];
  /** What will appear here. */
  title: string;
  /** One line on how to get there. */
  body: string;
  /** At most one action (NN/g empty states). */
  action?: { label: string; onPress: () => void; testID?: string };
}

export function EmptyState({ icon, art, title, body, action }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.root}>
      {art ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          // `tint` is `surface.raised` in the dark theme, so the object reads on both.
          style={[styles.disc, { backgroundColor: colors.tint }]}
        >
          <ArtImage source={art} aspectRatio={1} width={80} testID="art" />
        </View>
      ) : icon ? (
        <StateIcon name={icon} />
      ) : null}
      <Text variant="title3" accessibilityRole="header" style={styles.center}>
        {title}
      </Text>
      <Text variant="body" color="text.2" style={styles.center}>
        {body}
      </Text>
      {action && (
        <Button
          label={action.label}
          onPress={action.onPress}
          testID={action.testID}
          style={styles.action}
        />
      )}
    </View>
  );
}

// PROPOSED: an 80 object on a 112 disc.
const styles = StyleSheet.create({
  disc: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 32 },
  center: { textAlign: 'center' },
  action: { marginTop: 16 },
});
