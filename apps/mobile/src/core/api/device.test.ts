import * as SecureStore from 'expo-secure-store';

import { DEVICE_ID_KEY, getDeviceId, loadDeviceId, resetDeviceIdForTests } from './device';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

beforeEach(async () => {
  resetDeviceIdForTests();
  await SecureStore.deleteItemAsync(DEVICE_ID_KEY);
  jest.clearAllMocks();
});

describe('device id', () => {
  it('makes one UUIDv7 per install and keeps it in secure storage, this device only', async () => {
    const id = await loadDeviceId();
    expect(id).toMatch(UUID_V7);
    expect(getDeviceId()).toBe(id);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(DEVICE_ID_KEY, id, {
      keychainAccessible: 'this-device-only',
    });
  });

  it('reads the same id back on the next launch', async () => {
    const id = await loadDeviceId();
    resetDeviceIdForTests(); // a new launch: nothing in memory
    expect(await loadDeviceId()).toBe(id);
  });

  it('still gives an id for this launch when secure storage is unreadable', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error('locked'));
    const id = await loadDeviceId();
    expect(id).toMatch(UUID_V7);
    expect(getDeviceId()).toBe(id);
  });

  it('refuses to hand out an id before it is loaded', () => {
    expect(() => getDeviceId()).toThrow('loadDeviceId');
  });
});
