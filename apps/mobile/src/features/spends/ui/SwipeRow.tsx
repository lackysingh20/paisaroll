/**
 * A row that a swipe to the left opens, with Edit and Delete behind it (interaction-pass.md SP1).
 * The swipe itself never edits or deletes. The buttons are hidden from screen readers, which get the
 * same two as actions on the row itself. Needs a `GestureHandlerRootView` around the screen.
 */
import { Button, useReduceMotion, useTheme } from '@paisaroll/ui';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { ReduceMotion } from 'react-native-reanimated';

/** Farther than any drag: a closed row ignores swipes to the right, which are iOS's back gesture. */
const NEVER = 10_000;

export interface SwipeRowProps {
  children: ReactNode;
  edit: { label: string; onPress: () => void };
  remove: { label: string; onPress: () => void };
  testID: string;
}

export function SwipeRow({ children, edit, remove, testID }: SwipeRowProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const reduceMotion = useReduceMotion();
  return (
    <ReanimatedSwipeable
      overshootRight={false}
      // Reanimated's own reading of the setting is from the app's start (motion-haptics.md §8.1).
      animationOptions={{ reduceMotion: reduceMotion ? ReduceMotion.Always : ReduceMotion.Never }}
      dragOffsetFromLeft={open ? 10 : NEVER}
      onSwipeableWillOpen={() => setOpen(true)}
      onSwipeableWillClose={() => setOpen(false)}
      // The buttons sit behind the row, so the row needs the screen's own background.
      childrenContainerStyle={{ backgroundColor: colors.bg }}
      renderRightActions={(_progress, _translation, row) => (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.actions}
          testID={`${testID}-actions`}
        >
          <Button
            variant="secondary"
            label={edit.label}
            onPress={() => {
              row.close();
              edit.onPress();
            }}
            testID={`${testID}-edit`}
          />
          <Button
            variant="destructive"
            label={remove.label}
            onPress={() => {
              row.close();
              remove.onPress();
            }}
            testID={`${testID}-delete`}
          />
        </View>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
});
