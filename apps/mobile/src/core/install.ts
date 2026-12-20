import * as SecureStore from 'expo-secure-store';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { DEVICE_ID_KEY } from './api/device';
import { SESSION_KEY } from './api/token-store';
import { DB_KEY } from './db/key';
import { SIGNED_OUT_NOTICE_KEY } from './session/signed-out-notice';

/** Every secure-storage item that belongs to one install. */
const INSTALL_SCOPED_KEYS = [SESSION_KEY, DEVICE_ID_KEY, DB_KEY, SIGNED_OUT_NOTICE_KEY];
const MARKER = 'installed';

let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.install' }));

/**
 * App storage (MMKV) is wiped on uninstall, but the iOS Keychain is not. On the first launch of
 * an install, this deletes what an earlier install left in secure storage, so the device id is
 * per install and an old session never signs a reinstall in.
 */
export async function forgetPreviousInstall(): Promise<void> {
  if (store().getString(MARKER)) return;
  await Promise.all(INSTALL_SCOPED_KEYS.map((key) => SecureStore.deleteItemAsync(key)));
  store().set(MARKER, '1');
}

export function resetInstallMarkerForTests(): void {
  store().remove(MARKER);
}
