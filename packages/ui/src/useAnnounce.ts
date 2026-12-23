import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { spokenMoney } from './spokenMoney';

/**
 * A hook that says whether the screen it is called on is the one in front; the app's root gives its
 * router's. Without one, every screen counts as in front.
 */
export const ScreenInFront = createContext<() => boolean>(() => true);

/**
 * Has the screen reader read `message` when it appears or changes. Android reads live regions
 * (`accessibilityLiveRegion`), but iOS has none, so VoiceOver is told directly, queued after what
 * it is saying (WCAG 4.1.3 status messages). A tab stays mounted behind the open one, so a message
 * waits until its screen is in front.
 */
export function useAnnounce(message: string | undefined | null): void {
  const useInFront = useContext(ScreenInFront);
  const inFront = useInFront();
  const last = useRef<string | undefined | null>(undefined);
  useEffect(() => {
    if (!inFront) return;
    if (message && message !== last.current && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(spokenMoney(message), { queue: true });
    }
    last.current = message;
  }, [message, inFront]);
}

const PAUSE_MS = 1_000;

/**
 * `line` once it has changed and stopped changing for a second, so `useAnnounce` doesn't read a
 * result at every key or step. Null until then.
 */
export function useSettled(line: string | null): string | null {
  const [first] = useState(line);
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    if (line === (settled ?? first)) return;
    const timer = setTimeout(() => setSettled(line), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [line, settled, first]);
  return settled;
}
