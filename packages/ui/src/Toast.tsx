/**
 * Toast (components.md §33): one at a time, announced politely, never the only place information
 * lives. Shown for at least 4 s (PROPOSED there). Promoted from WS8's Spends folder; mount one
 * `ToastHost` for the whole app.
 */
import { radii } from '@paisaroll/design-tokens';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { useMotionValue } from './useMotionValue';

export const TOAST_MS = 4_000;
/** How far a toast rises as it comes in (motion-haptics.md §5). */
const RISE = 8;

interface ToastItem {
  id: number;
  text: string;
  spoken: string;
  icon?: ReactNode;
}
let current: ToastItem | null = null;
const listeners = new Set<() => void>();
let nextId = 1;

/**
 * `spoken` replaces `text` for screen readers, e.g. with the amount in words (accessibility §3.3).
 * `icon` is decorative, 24 high, and sits before the text (components.md §33).
 */
export function showToast(text: string, spoken: string = text, icon?: ReactNode): void {
  current = { id: nextId++, text, spoken, icon };
  listeners.forEach((l) => l());
  // VoiceOver has no live regions; TalkBack reads the region below.
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spoken);
}

/** For tests. */
export function resetToastForTests(): void {
  current = null;
}

export interface ToastHostProps {
  /** Distance from the bottom of the window, so the toast sits above the tab bar. */
  bottomOffset?: number;
}

/** Place once, last, so it sits above the content. Shows a toast fired before it mounted. */
export function ToastHost({ bottomOffset = 16 }: ToastHostProps) {
  const [toast, setToast] = useState(current);
  /** The id of the toast that has had its time and is fading out. */
  const [leaving, setLeaving] = useState<number | null>(null);

  useEffect(() => {
    const listener = () => setToast(current);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      if (current?.id === toast.id) current = null;
      setLeaving(toast.id);
    }, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <ToastCard
      key={toast.id}
      toast={toast}
      leaving={leaving === toast.id}
      onGone={() => setToast((t) => (t?.id === toast.id ? null : t))}
      bottomOffset={bottomOffset}
    />
  );
}

/** In: rises 8dp and fades. Out: fades. Reduce Motion: fades only. */
function ToastCard({
  toast,
  leaving,
  onGone,
  bottomOffset,
}: {
  toast: ToastItem;
  leaving: boolean;
  onGone: () => void;
  bottomOffset: number;
}) {
  const { colors } = useTheme();
  const fade = { duration: 'short', easing: 'emphasizedDecelerate' } as const;
  const rise = useMotionValue(1, { from: 0, ...fade });
  const opacity = useMotionValue(leaving ? 0 : 1, {
    from: 0,
    ...(leaving ? { duration: 'short', easing: 'emphasizedAccelerate' } : fade),
    reduced: fade,
    onEnd: () => {
      if (leaving) onGone();
    },
  });
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wrap, { bottom: bottomOffset, opacity, transform: [{ translateY }] }]}
      testID="toast-host"
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        accessibilityLabel={toast.spoken}
        style={[styles.toast, { backgroundColor: colors['surface.inverse'] }]}
        testID="toast"
      >
        {toast.icon}
        <Text variant="callout" color="text.onInverse" style={styles.text}>
          {toast.text}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  toast: {
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: { flexShrink: 1 },
});
