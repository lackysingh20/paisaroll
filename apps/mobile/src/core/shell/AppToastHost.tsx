import { ToastHost } from '@paisaroll/ui';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SHELL } from '@/core/strings';

/**
 * Room for the system tab bar, which has no height to read from JS (NativeTabs). PROPOSED: the
 * tallest of Android's 80dp bar and iOS's floating bar, so a toast sits above it
 * (components.md §33).
 */
export const TAB_BAR_ROOM = 80;

/** The app's one ToastHost, in the root layout, above the tab bar and the home indicator. */
export function AppToastHost() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(SHELL);
  return <ToastHost bottomOffset={insets.bottom + TAB_BAR_ROOM} closeLabel={t('common.close')} />;
}
