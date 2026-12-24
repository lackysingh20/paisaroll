import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from './theme';

export interface ScreenProps {
  children: ReactNode;
  /** Scrolls by default, so layouts hold at 200% text. */
  scroll?: boolean;
  /** Safe-area edges. Tab screens leave the bottom to the system tab bar. */
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
  /** Called while the screen is scrolled within one screenful of its end, for lists that page. */
  onNearEnd?: () => void;
}

export function Screen({
  children,
  scroll = true,
  edges = ['top', 'left', 'right'],
  contentStyle,
  testID,
  onNearEnd,
}: ScreenProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={edges}
      style={[styles.fill, { backgroundColor: colors.bg }]}
      testID={testID}
    >
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          contentInsetAdjustmentBehavior="automatic"
          // A tap on a button while the keyboard is up presses the button (instead of only
          // dismissing the keyboard), so "Send code" works on the first tap.
          keyboardShouldPersistTaps="handled"
          // The iOS number pad has no Done key: a drag closes the keyboard so it never hides Next.
          keyboardDismissMode="on-drag"
          onScroll={
            onNearEnd &&
            (({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              const left = contentSize.height - contentOffset.y - layoutMeasurement.height;
              if (left < layoutMeasurement.height) onNearEnd();
            })
          }
          scrollEventThrottle={onNearEnd && 100}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, styles.content, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, padding: 16, gap: 24 },
});
