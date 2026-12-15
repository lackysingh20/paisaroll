import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSession } from './SessionProvider';

/**
 * When a signed-in session ends (signed out here, or ended by the server: another phone, reuse,
 * revoked), returns to the start, where the launch gate decides what a signed-out person sees.
 * `useSession().signedOutReason` says why, for the screen that explains it (PRD §5.10 #7).
 */
export function useLeaveWhenSignedOut(): void {
  const { status } = useSession();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === 'signedIn') wasSignedIn.current = true;
    if (status === 'signedOut' && wasSignedIn.current) {
      wasSignedIn.current = false;
      router.replace('/');
    }
  }, [status]);
}
