import { act, renderHook } from '@testing-library/react-native';

import { useMotionSetting } from '../src';
import { mockReduceMotion } from './utils';

describe('useMotionSetting', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is null until the setting is known, then follows it live', async () => {
    const setting = mockReduceMotion(false);
    const seen: (boolean | null)[] = [];
    const { result } = await renderHook(() => {
      const value = useMotionSetting();
      seen.push(value);
      return value;
    });
    expect(seen[0]).toBeNull();
    expect(result.current).toBe(false);
    await act(async () => setting.change(true));
    expect(result.current).toBe(true);
  });
});
