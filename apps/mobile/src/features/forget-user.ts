import { useEffect, useRef } from 'react';

import { useSession } from '@/core/session/SessionProvider';

import { clearDraft } from './quiz/model/draft-store';
import { forgetMemory } from './spends/data/remote';

/**
 * When a signed-in session ends, for whatever reason, the phone lets go of what the next person to
 * use it could see: the quiz answers (P-Quiz opens without signing in, and a retake pre-fills it
 * with the saved ones) and the copies of server data kept in memory. The local database has its own
 * rule (OutboxProvider). A quiz started before sign-up is not touched (PRD §4.3 rule 8).
 */
export function useForgetUser(): void {
  const { status } = useSession();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (status === 'signedIn') wasSignedIn.current = true;
    if (status === 'signedOut' && wasSignedIn.current) {
      wasSignedIn.current = false;
      forgetMemory();
      void clearDraft();
    }
  }, [status]);
}
