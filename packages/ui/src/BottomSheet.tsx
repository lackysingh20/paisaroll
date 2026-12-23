/**
 * BottomSheet: a plain bottom sheet on RN's Modal (components.md §12 tokens): `bg` sheet (dark `surface.raised`),
 * `xl` top corners, a dimming scrim (`ink`; `bg` in dark). Android back and a visible button close it, never only a swipe
 * (WCAG 2.5.1). It slides up as the scrim fades in, and down on exit (motion-haptics.md §5); Reduce
 * Motion fades it in place. Promoted from WS7's reveal folder; `testID` also names the
 * scrim (`{testID}-scrim`) and the modal (`{testID}-modal`).
 */
import { radii } from '@paisaroll/design-tokens';
import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { sheetLeaving, whenSheetsGone } from './leavingSheets';
import { useReturnFocus } from './returnFocus';
import { useTheme } from './theme';
import { useMotionValue } from './useMotionValue';
import { useMotionSetting } from './useReduceMotion';

/**
 * The scrim's opacity (components.md §12: "the opacity value needs a token"). PROPOSED 0.4, as WS7
 * used; needs sign-off, and belongs next to `disabledOpacity` in design-tokens once approved.
 */
export const SCRIM_OPACITY = 0.4;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /**
   * After the sheet has left the screen. Navigate from here, not from `onClose`: on iOS a screen
   * can't be presented over a sheet that is still leaving.
   */
  onClosed?: () => void;
  children: ReactNode;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedSafeArea = Animated.createAnimatedComponent(SafeAreaView);

export function BottomSheet({ visible, onClose, onClosed, children, testID }: BottomSheetProps) {
  /** `up`: the modal is there, nothing visible in it yet. `entered`: from its entrance to its exit. */
  const [phase, setPhase] = useState<'gone' | 'up' | 'entered'>('gone');
  // Closed again before it entered: nothing was seen, so there's no exit to play.
  if (phase === 'up' && !visible) setPhase('gone');
  const shown = phase !== 'gone';
  const leaving = shown && !visible;
  useReturnFocus(shown, 'sheet');

  // A layout effect, so it's marked before a sheet opening in the same render looks.
  useLayoutEffect(() => (leaving ? sheetLeaving() : undefined), [leaving]);
  useEffect(
    () => (visible && !shown ? whenSheetsGone(() => setPhase('up')) : undefined),
    [visible, shown],
  );

  const closed = useRef(onClosed);
  useEffect(() => {
    closed.current = onClosed;
  });
  const wasShown = useRef(false);
  useEffect(() => {
    if (!shown && wasShown.current) closed.current?.();
    wasShown.current = shown;
  }, [shown]);

  return (
    <Modal
      visible={shown}
      transparent
      animationType="none"
      onRequestClose={() => {
        if (visible) onClose();
      }}
      testID={testID ? `${testID}-modal` : undefined}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Sheet
        open={visible}
        onClose={onClose}
        onEnter={() => setPhase('entered')}
        onLeft={() => setPhase('gone')}
        testID={testID}
      >
        {children}
      </Sheet>
    </Modal>
  );
}

function Sheet({
  open,
  onClose,
  onEnter,
  onLeft,
  children,
  testID,
}: {
  open: boolean;
  onClose: () => void;
  onEnter: () => void;
  onLeft: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const { colors, scheme } = useTheme();
  const setting = useMotionSetting();
  const window = useWindowDimensions();
  const progress = useMotionValue(open ? 1 : 0, {
    from: 0,
    ...(open
      ? { duration: 'medium', easing: 'emphasizedDecelerate' }
      : { duration: 'short', easing: 'emphasizedAccelerate' }),
    reduced: { duration: 'short', easing: 'standard' },
    onEnd: () => {
      if (!open) onLeft();
    },
  });
  // Made once: on iOS a view keeps what a replaced animated node last wrote to it, so new nodes while
  // the sheet moves can leave it below the screen, over its scrim. The sheet is never taller than the
  // window's longer side, so that distance is always off the screen.
  const [scrimOpacity] = useState(() =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [0, SCRIM_OPACITY] }),
  );
  const [translateY] = useState(() =>
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [Math.max(window.height, window.width), 0],
    }),
  );
  const enter = useRef(onEnter);
  // The entrance waits for the setting (useMotionValue), so it starts when that is known.
  useEffect(() => {
    if (setting !== null) enter.current();
  }, [setting]);
  // components.md §12 says `ink`, but dark `ink` is a light colour; dark uses `bg` so the scrim still dims.
  const scrim = scheme === 'dark' ? colors.bg : colors.ink;
  return (
    // A leaving sheet takes no taps, so a double tap can't confirm twice. `collapsable` keeps the frame
    // a stacking context throughout: `pointerEvents` alone would turn it into one, moving the scrim to
    // a new parent mid-exit, which crashes Android when the screen under the sheet is closing too.
    <View
      collapsable={false}
      style={styles.fill}
      pointerEvents={open ? 'auto' : 'none'}
      testID={testID ? `${testID}-frame` : undefined}
    >
      <AnimatedPressable
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: scrim,
            opacity: scrimOpacity,
          },
        ]}
        onPress={onClose}
        testID={testID ? `${testID}-scrim` : undefined}
        accessible={false}
        importantForAccessibility="no"
      />
      {/* SafeAreaView measures the inset natively inside the Modal's own window and needs no
            provider (Storybook included). The bottom inset is added to the 16 below. */}
      <AnimatedSafeArea
        edges={['bottom']}
        accessibilityViewIsModal
        // VoiceOver's two-finger scrub, as Android's back.
        onAccessibilityEscape={onClose}
        style={[
          styles.sheet,
          {
            // `tint` is `surface.raised` in the dark theme.
            backgroundColor: scheme === 'dark' ? colors.tint : colors.bg,
            paddingBottom: 16,
          },
          // Nothing animated until the setting is known, so the entrance's nodes are the first.
          setting === null
            ? styles.waiting
            : setting
              ? { opacity: progress }
              : { transform: [{ translateY }] },
        ]}
        testID={testID}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <Kept live={open}>{children}</Kept>
        </ScrollView>
      </AnimatedSafeArea>
    </View>
  );
}

/** Keeps the last content while the sheet leaves; callers often clear theirs as they close it. */
const Kept = memo(
  function Kept({ children }: { live: boolean; children: ReactNode }) {
    return <>{children}</>;
  },
  (_, next) => !next.live,
);

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: 8,
  },
  waiting: { opacity: 0 },
  content: { padding: 16, gap: 16 },
});
