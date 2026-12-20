/**
 * Why the last session ended, kept across a restart until P-Welcome has shown it (PROPOSED, lane C
 * item 5). Only `account_deleted` is kept: its banner carries the erase date (PRD §4.2, §10.7),
 * which a restart would otherwise lose. Secure storage, this device only, like the session.
 */
import * as SecureStore from 'expo-secure-store';

export const SIGNED_OUT_NOTICE_KEY = 'paisaroll.signedOutNotice.v1';

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface SignedOutNotice {
  reason: 'account_deleted';
  /** `DeletionRequest.scheduledFor`. */
  scheduledFor: string;
}

export async function saveSignedOutNotice(notice: SignedOutNotice): Promise<void> {
  await SecureStore.setItemAsync(SIGNED_OUT_NOTICE_KEY, JSON.stringify(notice), OPTIONS);
}

/** The kept notice, or null when there is none or it can't be read. */
export async function loadSignedOutNotice(): Promise<SignedOutNotice | null> {
  try {
    const raw = await SecureStore.getItemAsync(SIGNED_OUT_NOTICE_KEY, OPTIONS);
    const notice = raw ? (JSON.parse(raw) as Partial<SignedOutNotice>) : null;
    return notice?.reason === 'account_deleted' && typeof notice.scheduledFor === 'string'
      ? { reason: notice.reason, scheduledFor: notice.scheduledFor }
      : null;
  } catch {
    return null;
  }
}

export async function clearSignedOutNotice(): Promise<void> {
  await SecureStore.deleteItemAsync(SIGNED_OUT_NOTICE_KEY, OPTIONS);
}
