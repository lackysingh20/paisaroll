import { setHapticsEnabled as applyHaptics } from '@paisaroll/ui';
import { createMMKV, type MMKV } from 'react-native-mmkv';

/**
 * Settings kept on this phone only (MMKV, not encrypted): never tokens, personal data or money.
 * They stay through sign-out, because they belong to the phone, not the account.
 */
let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.prefs' }));

const HAPTICS = 'haptics.enabled';

/** The in-app haptics switch (motion-haptics.md §7.4); on by default. */
export function hapticsEnabled(): boolean {
  return store().getBoolean(HAPTICS) ?? true;
}

/** Saves the switch and applies it at once. */
export function setHapticsEnabled(value: boolean): void {
  store().set(HAPTICS, value);
  applyHaptics(value);
}

/** At launch: hands the saved settings to the code that uses them. */
export function applyStoredPrefs(): void {
  applyHaptics(hapticsEnabled());
}
