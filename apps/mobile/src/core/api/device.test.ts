import { randomUUID } from 'expo-crypto';

import { getDeviceId } from './device';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'uuid-1') }));

describe('getDeviceId', () => {
  it('creates one id per install and returns it on every call', () => {
    expect(getDeviceId()).toBe('uuid-1');
    expect(getDeviceId()).toBe('uuid-1');
    expect(randomUUID).toHaveBeenCalledTimes(1);
  });
});
