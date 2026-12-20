/**
 * A screen heading that screen-reader focus can be moved to (accessibility.md §3.4). The shared `Text`
 * takes no ref, so the heading role and label sit on a wrapping View. Promoted from WS7's quiz folder.
 */
import type { TypeStyleName } from '@paisaroll/design-tokens';
import type { ComponentRef, Ref } from 'react';
import { View } from 'react-native';

import { Text } from './Text';

export type HeadingRef = ComponentRef<typeof View>;

export interface HeadingProps {
  text: string;
  /** What screen readers hear, when it differs from the text (e.g. with "Step 2 of 5"). */
  accessibilityLabel?: string;
  variant?: TypeStyleName;
  ref?: Ref<HeadingRef>;
  testID?: string;
}

export function Heading({
  text,
  accessibilityLabel,
  variant = 'title2',
  ref,
  testID,
}: HeadingProps) {
  return (
    <View
      ref={ref}
      accessible
      accessibilityRole="header"
      accessibilityLabel={accessibilityLabel ?? text}
      testID={testID}
    >
      <Text variant={variant}>{text}</Text>
    </View>
  );
}
