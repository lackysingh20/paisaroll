import * as Application from 'expo-application';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { Platform } from 'react-native';

/** PROPOSED code format until the referral spec lands: 4–16 letters and digits, case-insensitive. */
const CODE = /^[A-Za-z0-9]{4,16}$/;
const PENDING = 'pending';
const INSTALL_CHECKED = 'installReferrerChecked';

let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.referral' }));

export function normalizeReferralCode(raw: string): string | null {
  const code = raw.trim();
  return CODE.test(code) ? code.toUpperCase() : null;
}

/** Play Install Referrer string, e.g. "code=ASHA12&utm_source=invite" (PROPOSED format). */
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
