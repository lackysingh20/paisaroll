import { useTheme } from '@paisaroll/ui';
import { useEffect } from 'react';

import { useOnline } from '@/core/network/useOnline';
import { useSession } from '@/core/session/SessionProvider';

import { setCommonProperties } from './analytics';

/**
 * What the phone knows for every event (events.md §2): theme, connection and plan tier (`free` in
 * V1). The level is set where the assessment is read, the day of the cycle where the tracker is.
 */
export function useSharedProperties() {
  const { scheme } = useTheme();
  const online = useOnline();
  const { status } = useSession(); // signing out forgets them all (`stopAnalytics`)
  useEffect(
    () => setCommonProperties({ theme: scheme, online, plan_tier: 'free' }),
    [scheme, online, status],
  );
}
