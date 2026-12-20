/**
 * Toast (components.md §33): one at a time, announced politely, never the only place information
 * lives. Shown for at least 4 s (PROPOSED there). Promoted from WS8's Spends folder; mount one
 * `ToastHost` for the whole app.
 */
import { radii } from '@paisaroll/design-tokens';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

export const TOAST_MS = 4_000;

let current: { id: number; text: string; spoken: string } | null = null;
const listeners = new Set<() => void>();
let nextId = 1;

/** `spoken` replaces `text` for screen readers, e.g. with the amount in words (accessibility §3.3). */
export function showToast(text: string, spoken: string = text): void {
  current = { id: nextId++, text, spoken };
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
  const { colors } = useTheme();
  const [toast, setToast] = useState(current);

  useEffect(() => {
    const listener = () => setToast(current);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      if (current?.id === toast.id) current = null;
      setToast(null);
    }, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: bottomOffset }]} testID="toast-host">
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        accessibilityLabel={toast.spoken}
        style={[styles.toast, { backgroundColor: colors['surface.inverse'] }]}
        testID="toast"
      >
        <Text variant="callout" color="text.onInverse">
          {toast.text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  toast: { borderRadius: radii.lg, paddingHorizontal: 16, paddingVertical: 12 },
});
