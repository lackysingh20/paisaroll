import { StyleSheet, View } from 'react-native';

import { Button } from './Button';
import type { IconName } from './Icon';
import { StateIcon } from './StateIcon';
import { Text } from './Text';

export interface EmptyStateProps {
  /** Shown until the art (A5) arrives. */
  icon?: IconName;
  /** What will appear here. */
  title: string;
  /** One line on how to get there. */
  body: string;
  /** At most one action (NN/g empty states). */
  action?: { label: string; onPress: () => void; testID?: string };
}

export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  return (
    <View style={styles.root}>
      {icon ? <StateIcon name={icon} /> : null}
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

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 32 },
  center: { textAlign: 'center' },
  action: { marginTop: 16 },
});
