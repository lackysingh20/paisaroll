import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { spokenMoney } from './spokenMoney';

/**
 * Has the screen reader read `message` when it appears or changes. Android reads live regions
 * (`accessibilityLiveRegion`), but iOS has none, so VoiceOver is told directly, queued after what
 * it is saying (WCAG 4.1.3 status messages).
 */
export function useAnnounce(message: string | undefined | null): void {
  const last = useRef<string | undefined | null>(undefined);
  useEffect(() => {
    if (message && message !== last.current && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibilityWithOptions(spokenMoney(message), { queue: true });
    }
    last.current = message;
  }, [message]);
}
