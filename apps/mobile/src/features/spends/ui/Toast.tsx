/**
 * Toast (components.md §33): one at a time, announced politely, never the only place information
 * lives. Shown for at least 4 s (PROPOSED there). Spends now uses `@paisaroll/ui`'s `showToast` and
 * the app-wide host; this copy stays until the other screens that import it move too (WS-3.md).
 */
import { radii } from '@paisaroll/design-tokens';
import { Text, useTheme } from '@paisaroll/ui';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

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

/** Place once per screen, last, so it sits above the content. */
export function ToastHost() {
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
    <View pointerEvents="none" style={styles.wrap}>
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

/**
 * A ToastHost mounted only while its screen has focus, so tabs that stay mounted don't show a
 * second copy. A toast fired just before focus returns (e.g. Save, then back) still shows: the
 * host reads the current toast when it mounts.
 */
export function FocusedToastHost() {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused ? <ToastHost /> : null;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  toast: { borderRadius: radii.lg, paddingHorizontal: 16, paddingVertical: 12 },
});
