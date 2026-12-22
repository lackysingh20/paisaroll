import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSession } from './SessionProvider';

const HELP = '/you/help';

/**
 * When a signed-in session ends (signed out here, or ended by the server: another phone, reuse,
 * revoked), returns to the start, where the launch gate decides what a signed-out person sees.
 * `useSession().signedOutReason` says why, for the screen that explains it (PRD §5.10 #7).
 *
 * Help needs no account (conflict-log 99), so it stays open, with the start underneath for Back.
 */
export function useLeaveWhenSignedOut(): void {
  const { status } = useSession();
  const pathname = usePathname();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === 'signedIn') wasSignedIn.current = true;
    if (status === 'signedOut' && wasSignedIn.current) {
      wasSignedIn.current = false;
      router.replace('/');
      if (pathname === HELP || pathname.startsWith(`${HELP}/`)) {
        router.push(HELP);
        if (pathname !== HELP) router.push(pathname as Href);
      }
    }
  }, [status, pathname]);
}
