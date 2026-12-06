import { randomUUID } from 'expo-crypto';
import { createMMKV, type MMKV } from 'react-native-mmkv';

const KEY = 'deviceId';

let storage: MMKV | undefined;

/**
 * Install-scoped device id (contract `deviceId`). Kept in app storage, which is wiped on uninstall;
 * the Keychain would survive a reinstall on iOS.
 */
export function getDeviceId(): string {
  storage ??= createMMKV({ id: 'paisaroll.device' });
  let id = storage.getString(KEY);
  if (!id) {
    id = randomUUID();
    storage.set(KEY, id);
  }
  return id;
}
