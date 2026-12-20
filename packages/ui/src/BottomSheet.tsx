/**
 * BottomSheet: a plain bottom sheet on RN's Modal (components.md §12 tokens): `bg` sheet (dark `surface.raised`),
 * `xl` top corners, a dimming scrim (`ink`; `bg` in dark). Android back and a visible button close it, never only a swipe
 * (WCAG 2.5.1). Reduce Motion fades. Promoted from WS7's reveal folder; `testID` also names the
 * scrim (`{testID}-scrim`) and the modal (`{testID}-modal`).
 */
import { radii } from '@paisaroll/design-tokens';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

/**
 * The scrim's opacity (components.md §12: "the opacity value needs a token"). PROPOSED 0.4, as WS7
 * used; needs sign-off, and belongs next to `disabledOpacity` in design-tokens once approved.
 */
export const SCRIM_OPACITY = 0.4;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}

export function BottomSheet({ visible, onClose, children, testID }: BottomSheetProps) {
  const { colors, scheme } = useTheme();
  const reduceMotion = useReduceMotion();
  // components.md §12 says `ink`, but dark `ink` is a light colour; dark uses `bg` so the scrim still dims.
  const scrim = scheme === 'dark' ? colors.bg : colors.ink;
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
      testID={testID ? `${testID}-modal` : undefined}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: scrim, opacity: SCRIM_OPACITY }]}
          onPress={onClose}
          testID={testID ? `${testID}-scrim` : undefined}
          accessible={false}
          importantForAccessibility="no"
        />
        {/* SafeAreaView, not useSafeAreaInsets: it needs no provider, so it works when the app and this
            package resolve different copies of react-native-safe-area-context (pnpm peer sets). The
            bottom inset is added to the 16 below. */}
        <SafeAreaView
          edges={['bottom']}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              // `tint` is `surface.raised` in the dark theme.
              backgroundColor: scheme === 'dark' ? colors.tint : colors.bg,
              paddingBottom: 16,
            },
          ]}
          testID={testID}
        >
          <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: 8,
  },
  content: { padding: 16, gap: 16 },
});
