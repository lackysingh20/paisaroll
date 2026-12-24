/**
 * Toast (components.md §33): one at a time, announced politely, never the only place information
 * lives. Shown for at least 4 s (PROPOSED there), or 5 s with an action such as Undo (CL 98, Q33).
 * It waits while touched (CL 107, M16). With a screen reader on, one with an action stays until it is used or closed (CL 102).
 * Promoted from WS8's Spends folder; mount one `ToastHost` for the whole app.
 */
import { radii, touchTarget } from '@paisaroll/design-tokens';
import { isValidElement, useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
} from 'react-native';

import { Icon } from './Icon';
import { spokenMoney } from './spokenMoney';
import { Text } from './Text';
import { useTheme } from './theme';
import { OnInverse, useFocusRing } from './useFocusRing';
import { useMotionValue } from './useMotionValue';

export const TOAST_MS = 4_000;
export const ACTION_TOAST_MS = 5_000;
/** How far a toast rises as it comes in (motion-haptics.md §5). */
const RISE = 8;

/** Exactly one of `onPress` and `onClose` runs, once. */
export interface ToastAction {
  /** "Undo". */
  label: string;
  onPress: () => void;
  /** The toast closed without the action: its time passed, it was closed, or another replaced it. */
  onClose: () => void;
}

interface ToastItem {
  id: number;
  text: string;
  spoken: string;
  icon?: ReactNode;
  action?: ToastAction;
}
/** The open toast; null once it starts to fade. */
let current: ToastItem | null = null;
/** Plain toasts wait while one with an action is open, so they never cut its time short. */
let queue: ToastItem[] = [];
const listeners = new Set<() => void>();
let nextId = 1;

/**
 * `spoken` replaces `text` for screen readers, e.g. with the amount in words (accessibility §3.3).
 * The third argument is either a decorative icon, 24 high, before the text (components.md §33), or
 * an action such as Undo.
 */
export function showToast(text: string, spoken?: string, icon?: ReactNode): void;
export function showToast(text: string, spoken: string | undefined, action: ToastAction): void;
export function showToast(
  text: string,
  spoken: string = spokenMoney(text),
  extra?: ReactNode | ToastAction,
): void {
  const action = isToastAction(extra) ? extra : undefined;
  const icon = action ? undefined : (extra as ReactNode);
  const toast = { id: nextId++, text, spoken, icon, action };
  if (current?.action && !action) queue.push(toast);
  else open(toast);
}

function isToastAction(x: unknown): x is ToastAction {
  return (
    typeof x === 'object' && x !== null && !isValidElement(x) && 'onPress' in x && 'label' in x
  );
}

function open(toast: ToastItem): void {
  const replaced = current;
  current = toast;
  listeners.forEach((l) => l());
  // VoiceOver has no live regions; TalkBack reads the region below.
  if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(toast.spoken);
  replaced?.action?.onClose();
}

function close(toast: ToastItem, how: 'onPress' | 'onClose'): void {
  if (current?.id !== toast.id) return;
  current = null;
  const next = queue.shift();
  if (next) open(next);
  else listeners.forEach((l) => l());
  toast.action?.[how]();
}

/** Closes an open action toast now, as if its time had passed. */
export function closeActionToast(): void {
  if (current?.action) close(current, 'onClose');
}

/** For tests. */
export function resetToastForTests(): void {
  current = null;
  queue = [];
}

export interface ToastHostProps {
  /** Distance from the bottom of the window, so the toast sits above the tab bar. */
  bottomOffset?: number;
  /** "Close": the button's name, shown with an action while a screen reader is on. */
  closeLabel?: string;
}

/** Whether a screen reader is on, followed live; off until the first read resolves. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled().then((value) => {
      if (active) setOn(value);
    });
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return on;
}

/** Place once, last, so it sits above the content. Shows a toast fired before it mounted. */
export function ToastHost({ bottomOffset = 16, closeLabel }: ToastHostProps) {
  /** `leaving`: closed, and fading out. */
  const [{ toast, leaving }, setShown] = useState({ toast: current, leaving: false });
  const screenReader = useScreenReader();
  const stays = screenReader && toast?.action !== undefined;
  /** The toast under a finger: it waits, then has its full time again (WCAG 2.2.1). */
  const [touched, setTouched] = useState<number | null>(null);
  const held = toast !== null && touched === toast.id;

  useEffect(() => {
    const listener = () =>
      setShown((s) => (current ? { toast: current, leaving: false } : { ...s, leaving: true }));
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);

  useEffect(() => {
    if (!toast || stays || held) return;
    // PROPOSED: turning the screen reader off while it's open starts the 5 s afresh.
    const timer = setTimeout(
      () => close(toast, 'onClose'),
      toast.action ? ACTION_TOAST_MS : TOAST_MS,
    );
    return () => clearTimeout(timer);
  }, [toast, stays, held]);

  if (!toast) return null;
  return (
    <ToastCard
      key={toast.id}
      toast={toast}
      leaving={leaving}
      onGone={() =>
        setShown((s) => (s.toast?.id === toast.id ? { toast: null, leaving: false } : s))
      }
      bottomOffset={bottomOffset}
      closeLabel={stays ? closeLabel : undefined}
      onTouch={(on) => setTouched(on ? toast.id : null)}
    />
  );
}

/** In: rises 8dp and fades. Out: fades. Reduce Motion: fades only. */
function ToastCard({
  toast,
  leaving,
  onGone,
  bottomOffset,
  closeLabel,
  onTouch,
}: {
  toast: ToastItem;
  leaving: boolean;
  onGone: () => void;
  bottomOffset: number;
  /** Shows the Close button. */
  closeLabel?: string;
  onTouch: (on: boolean) => void;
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
      pointerEvents={leaving ? 'none' : 'box-none'}
      style={[styles.wrap, { bottom: bottomOffset, opacity, transform: [{ translateY }] }]}
      testID="toast-host"
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        accessibilityLabel={toast.spoken}
        onTouchStart={() => onTouch(true)}
        onTouchEnd={() => onTouch(false)}
        onTouchCancel={() => onTouch(false)}
        style={[styles.toast, { backgroundColor: colors['surface.inverse'] }]}
        testID="toast"
      >
        {toast.icon}
        {/* The bar has the words; this label keeps `Text` from repeating them. */}
        <Text
          variant="callout"
          color="text.onInverse"
          accessibilityLabel={toast.text}
          style={styles.text}
        >
          {toast.text}
        </Text>
        <OnInverse.Provider value>
          {toast.action ? (
            <ToastButton
              label={toast.action.label}
              onPress={() => close(toast, 'onPress')}
              testID="toast-action"
            >
              <Text variant="headline" color="accent.onInverse">
                {toast.action.label}
              </Text>
            </ToastButton>
          ) : null}
          {/* PROPOSED: Close (components.md §33) shows only when the toast won't close by itself. */}
          {closeLabel ? (
            <ToastButton
              label={closeLabel}
              onPress={() => close(toast, 'onClose')}
              testID="toast-close"
            >
              <Icon name="close" color="text.onInverse" />
            </ToastButton>
          ) : null}
        </OnInverse.Provider>
      </View>
    </Animated.View>
  );
}

function ToastButton({ label, ...rest }: PressableProps & { label: string }) {
  const { focus, ring } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...focus}
      {...rest}
      style={[styles.action, ring]}
    />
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
    gap: 16,
  },
  text: { flex: 1 },
  // The bar's padding is part of the target, so an action doesn't make the bar taller than 56.
  action: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    marginVertical: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
