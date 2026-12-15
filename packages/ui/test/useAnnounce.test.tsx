import { renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { useAnnounce } from '../src';

describe('useAnnounce', () => {
  const original = Platform.OS;
  let announce: jest.SpyInstance;
  beforeEach(() => {
    announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined);
  });
  afterEach(() => {
    Platform.OS = original;
    announce.mockRestore();
  });

  it('on iOS, has VoiceOver read a new message once, after what it is saying', async () => {
    Platform.OS = 'ios';
    const { rerender } = await renderHook((p: { m?: string }) => useAnnounce(p.m), {
      initialProps: { m: undefined },
    });
    expect(announce).not.toHaveBeenCalled();
    await rerender({ m: 'Enter a valid 10-digit mobile number' });
    await rerender({ m: 'Enter a valid 10-digit mobile number' });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Enter a valid 10-digit mobile number', { queue: true });
    await rerender({ m: undefined });
    await rerender({ m: 'Enter a valid 10-digit mobile number' });
    expect(announce).toHaveBeenCalledTimes(2); // the same error again is news again
  });

  it('on Android, leaves it to the live region', async () => {
    Platform.OS = 'android';
    await renderHook(() => useAnnounce('Something went wrong'));
    expect(announce).not.toHaveBeenCalled();
  });
});
