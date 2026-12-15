import * as SecureStore from 'expo-secure-store';

import { SESSION_KEY } from './api/token-store';
import { DEVICE_ID_KEY } from './api/device';
import { DB_KEY } from './db/key';
import { forgetPreviousInstall, resetInstallMarkerForTests } from './install';

describe('forgetPreviousInstall', () => {
  beforeEach(() => resetInstallMarkerForTests());

  it('on a fresh install, deletes what an earlier install left in the iOS Keychain', async () => {
    await SecureStore.setItemAsync(SESSION_KEY, '{"old":true}');
    await SecureStore.setItemAsync(DEVICE_ID_KEY, 'old-device');
    await SecureStore.setItemAsync(DB_KEY, 'old-database-key');
    await forgetPreviousInstall();
    expect(await SecureStore.getItemAsync(SESSION_KEY)).toBeNull();
    expect(await SecureStore.getItemAsync(DEVICE_ID_KEY)).toBeNull();
    expect(await SecureStore.getItemAsync(DB_KEY)).toBeNull();
  });

  it('leaves secure storage alone on every later launch', async () => {
    await forgetPreviousInstall();
    await SecureStore.setItemAsync(SESSION_KEY, '{"current":true}');
    await forgetPreviousInstall();
    expect(await SecureStore.getItemAsync(SESSION_KEY)).toBe('{"current":true}');
  });
});
