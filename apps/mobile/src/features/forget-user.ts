import { useEffect, useRef } from 'react';
import { createMMKV } from 'react-native-mmkv';

import { useSession } from '@/core/session/SessionProvider';

import { forgetVisit } from './home/model/what-changed';
import { clearDraft } from './quiz/model/draft-store';
import { forgetMemory } from './spends/data/remote';
import { deletePickedCopies } from './statements/data/picked-copies';
import { forgetPreviews } from './statements/data/preview';

/** Stores with one value per member, whose key ends with or holds the member's id. */
const PER_MEMBER_STORES = ['paisaroll.home', 'paisaroll.you'];
/** Stores that hold only the last member's id and answer. */
const LAST_MEMBER_STORES = ['paisaroll.telemetry', 'paisaroll.push'];

/** The account is gone, so its id, "shown once" flags and export id leave the phone (retention.md §10). */
function forgetAccount(userId: string): void {
  for (const id of PER_MEMBER_STORES) {
    const store = createMMKV({ id });
    for (const key of store.getAllKeys()) if (key.includes(userId)) store.remove(key);
  }
  for (const id of LAST_MEMBER_STORES) createMMKV({ id }).clearAll();
}

/**
 * When a signed-in session ends, for whatever reason, the phone lets go of what the next person to
 * use it could see: the quiz answers (P-Quiz opens without signing in, and a retake pre-fills it
 * with the saved ones), a statement picked but not sent, the last visit's coins and streak, and the
 * copies of server data kept in memory. The local database has its own rule (OutboxProvider). A quiz
 * started before sign-up is not touched (PRD §4.3 rule 8). What each store keeps, and why, is in
 * storage-clear-matrix.test.tsx.
 */
export function useForgetUser(): void {
  const { status, userId, signedOutReason } = useSession();
  const lastUser = useRef<string | null>(null);

  // Left by a run that was closed between picking a statement and sending it.
  useEffect(deletePickedCopies, []);

  useEffect(() => {
    if (status === 'signedIn') lastUser.current = userId;
    if (status === 'signedOut' && lastUser.current) {
      forgetMemory();
      forgetPreviews();
      forgetVisit();
      deletePickedCopies();
      void clearDraft();
      if (signedOutReason === 'account_deleted') forgetAccount(lastUser.current);
      lastUser.current = null;
    }
  }, [status, userId, signedOutReason]);
}
