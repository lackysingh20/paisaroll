import { useEffect } from 'react';
import { AppState } from 'react-native';

import { track } from './analytics';

/**
 * `app_opened` (events.md §4.1): at launch, and each time the app comes back from the background.
 * `source` and `cold_start_ms` aren't sent: a tapped notification or link is only known after the
 * app is open, and events.md gives `cold_start_ms` no bands.
 */
export function useAppOpened() {
  useEffect(() => {
    track('app_opened', { cold_start: true });
    let away = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      if (state !== 'active' || !away) return;
      away = false;
      track('app_opened', { cold_start: false });
    });
    return () => subscription.remove();
  }, []);
}
