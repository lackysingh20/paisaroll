import * as Application from 'expo-application';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { Platform } from 'react-native';

/** ADR 0200 #3: 8 characters from 23456789ABCDEFGHJKLMNPQRSTUVWXYZ (no 0, O, 1 or I), any case. */
const CODE_LENGTH = 8;
const CODE = /^[2-9A-HJ-NP-Z]{8}$/;
const PENDING = 'pending';
const INSTALL_CHECKED = 'installReferrerChecked';

let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.referral' }));

export function normalizeReferralCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

/** The invite field: trimmed, upper case, at most 8. Paste-safe, unlike a native maxLength. */
export function cleanReferralInput(raw: string): string {
  return raw.trim().toUpperCase().slice(0, CODE_LENGTH);
}

/** Play Install Referrer string, e.g. "code=ASHA2345&utm_source=invite" (PROPOSED format). */
export function referralFromInstallReferrer(referrer: string): string | null {
  for (const pair of referrer.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key === 'code') return normalizeReferralCode(decodeURIComponent(value));
  }
  return null;
}

/** Keeps the code from an invite link until sign-up, where it pre-fills the referral field. */
export function savePendingReferral(raw: string): boolean {
  const code = normalizeReferralCode(raw);
  if (code) store().set(PENDING, code);
  return code !== null;
}

export function getPendingReferral(): string | null {
  return store().getString(PENDING) ?? null;
}

export function clearPendingReferral(): void {
  store().remove(PENDING);
}

/** Android, first launch only: reads the Play Install Referrer once. A link code always wins. */
export async function captureInstallReferrer(): Promise<void> {
  if (Platform.OS !== 'android' || store().getString(INSTALL_CHECKED)) return;
  store().set(INSTALL_CHECKED, '1');
  try {
    const code = referralFromInstallReferrer(await Application.getInstallReferrerAsync());
    if (code && !getPendingReferral()) store().set(PENDING, code);
  } catch {
    // No referrer available: nothing to pre-fill.
  }
}
