/**
 * A status or error line that appears after something happened (WCAG 4.1.3; accessibility.md §3.3):
 * read out without moving focus, by the live region on Android and `useAnnounce` on iOS. An error
 * also has an icon, so it isn't told by colour alone.
 */
import { StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Text, type TextProps } from './Text';
import { useAnnounce } from './useAnnounce';

export interface StatusTextProps extends Pick<TextProps, 'variant' | 'color'> {
  text: string;
  /** What screen readers hear when it differs, e.g. with amounts in words. */
  spoken?: string;
  tone?: 'info' | 'error';
  /** On the text; the error's icon is `{testID}-icon`. */
  testID?: string;
}

export function StatusText({
  text,
  spoken,
  tone = 'info',
  variant = 'body',
  color,
  testID,
}: StatusTextProps) {
  useAnnounce(spoken ?? text);
  const error = tone === 'error';
  const words = (
    <Text
      variant={variant}
      color={error ? 'error' : color}
      accessibilityLiveRegion="polite"
      accessibilityLabel={spoken}
      style={error && styles.flex}
      testID={testID}
    >
      {text}
    </Text>
  );
  if (!error) return words;
  return (
    <View style={styles.row}>
      <Icon
        name="error"
        size={variant === 'footnote' ? 16 : 20}
        color="error"
        testID={testID ? `${testID}-icon` : undefined}
      />
      {words}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
