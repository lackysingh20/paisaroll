import { act, renderHook } from '@testing-library/react-native';

import { useReduceMotion } from '../src';
import { mockReduceMotion } from './utils';

describe('useReduceMotion', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads the setting and reacts to live changes', async () => {
    const setting = mockReduceMotion(false);
    const { result } = await renderHook(() => useReduceMotion());
    expect(result.current).toBe(false);
    await act(async () => setting.change(true));
    expect(result.current).toBe(true);
    await act(async () => setting.change(false));
    expect(result.current).toBe(false);
  });

  it('assumes reduced motion until the setting is known', async () => {
    mockReduceMotion(false);
    let first: boolean | undefined;
    await renderHook(() => {
      const value = useReduceMotion();
      first ??= value;
      return value;
    });
    expect(first).toBe(true);
  });
});
