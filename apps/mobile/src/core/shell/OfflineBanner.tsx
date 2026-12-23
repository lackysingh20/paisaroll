/**
 * The offline banner (conflict-log 107 C1; PRD §3.2 "Cached content + offline banner"): one line at
 * the top of the four tabs while the phone is offline. `offline_banner_shown` is counted the first
 * time per session it appears (events.md §4).
 */
import { StatusText } from '@paisaroll/ui';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useOnline } from '@/core/network/useOnline';
import { SHELL } from '@/core/strings';
import { track } from '@/core/telemetry/analytics';

let shownThisSession = false;

/** Test-only: count the next banner as the session's first. */
export function resetOfflineBannerForTests(): void {
  shownThisSession = false;
}

/** `tab` names the testID, `offline-banner-{tab}`: all four tabs can be mounted at once. */
export function OfflineBanner({ tab }: { tab: 'home' | 'spends' | 'goals' | 'you' }) {
  const { t } = useTranslation(SHELL);
  const online = useOnline();
  useEffect(() => {
    if (online || shownThisSession) return;
    shownThisSession = true;
    track('offline_banner_shown');
  }, [online]);
  if (online) return null;
  return <StatusText color="text.2" text={t('offline.banner')} testID={`offline-banner-${tab}`} />;
}
