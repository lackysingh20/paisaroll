/**
 * "Intro seen" flag (PRD §4.2: shown once; a reinstall shows it again). It holds no personal data, so
 * it lives in a plain device store, not the encrypted quiz draft.
 */
import { createMMKV } from 'react-native-mmkv';

const KEY = 'introSeen';

let store: ReturnType<typeof createMMKV> | undefined;
function open() {
  store ??= createMMKV({ id: 'paisaroll.onboarding' });
  return store;
}

export function hasSeenIntro(): boolean {
  return open().getString(KEY) === '1';
}

export function markIntroSeen(): void {
  open().set(KEY, '1');
}

/** Test-only: forget the flag, as a reinstall would. */
export function clearIntroSeenForTests(): void {
  open().remove(KEY);
}
