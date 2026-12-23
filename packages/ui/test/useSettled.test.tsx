import { act, renderHook } from '@testing-library/react-native';

import { useSettled } from '../src';

describe('useSettled', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives the line once it has stopped changing for a second, and not the first one', async () => {
    const { result, rerender } = await renderHook((p: { line: string }) => useSettled(p.line), {
      initialProps: { line: '₹1' },
    });
    await act(async () => void jest.advanceTimersByTime(2_000));
    expect(result.current).toBeNull(); // nothing changed yet
    await rerender({ line: '₹10' });
    await act(async () => void jest.advanceTimersByTime(900));
    await rerender({ line: '₹100' });
    await act(async () => void jest.advanceTimersByTime(900));
    expect(result.current).toBeNull();
    await act(async () => void jest.advanceTimersByTime(100));
    expect(result.current).toBe('₹100');
  });
});
