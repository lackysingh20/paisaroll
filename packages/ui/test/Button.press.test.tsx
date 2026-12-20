import { act, fireEvent, screen } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';

import { Button } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

/** The button's current scale (1 when it has no transform). */
function scale(): number {
  const style = StyleSheet.flatten(screen.getByRole('button').props.style);
  const t = (style.transform ?? []) as { scale?: number }[];
  return t.find((x) => x.scale !== undefined)?.scale ?? 1;
}

// components.md §1 "Motion and haptics": scale 0.97 over `micro` (100ms), `standard` easing;
// Reduce Motion: no scale (WS-3 open question 6).
describe('Button press motion', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('scales to 0.97 over 100ms with standard easing while pressed, and back on release', async () => {
    mockReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    await renderThemed(<Button label="Next" />);
    await act(async () => undefined);
    timing.mockClear();
    await fireEvent(screen.getByRole('button'), 'pressIn');
    expect(timing).toHaveBeenLastCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({ toValue: 0.97, duration: 100, easing: expect.any(Function) }),
    );
    await fireEvent(screen.getByRole('button'), 'pressOut');
    expect(timing).toHaveBeenLastCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({ toValue: 1, duration: 100 }),
    );
    expect(StyleSheet.flatten(screen.getByRole('button').props.style).transform).toBeDefined();
  });

  it('under Reduce Motion: no scale, the pressed fill only', async () => {
    mockReduceMotion(true);
    await renderThemed(<Button label="Next" />);
    await act(async () => undefined);
    const timing = jest.spyOn(Animated, 'timing');
    await fireEvent(screen.getByRole('button'), 'pressIn');
    await act(async () => {
      jest.advanceTimersByTime(150);
    });
    expect(timing).not.toHaveBeenCalled();
    expect(scale()).toBe(1);
  });

  it('still calls the caller’s pressIn and pressOut', async () => {
    mockReduceMotion(false);
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    await renderThemed(<Button label="Next" onPressIn={onPressIn} onPressOut={onPressOut} />);
    await act(async () => undefined);
    await fireEvent(screen.getByRole('button'), 'pressIn');
    await fireEvent(screen.getByRole('button'), 'pressOut');
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });
});
