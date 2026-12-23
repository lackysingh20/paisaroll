import { colors, durations } from '@paisaroll/design-tokens';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { nearestIndex, Slider, ThemeProvider } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

/** A 328-wide slider with 11 positions: x = 14 + 30 × index. */
async function setup(index: number | null = null, scheme: 'light' | 'dark' = 'light') {
  const onChange = jest.fn();
  await renderThemed(
    <Slider
      steps={11}
      index={index}
      onChange={onChange}
      accessibilityLabel="Salary"
      valueText="Not set"
      testID="slider"
    />,
    scheme,
  );
  const slider = screen.getByTestId('slider');
  await fireEvent(slider, 'layout', { nativeEvent: { layout: { width: 328, height: 48 } } });
  const touch = (pageX: number, pageY: number, locationX = pageX) => ({
    nativeEvent: { pageX, pageY, locationX },
  });
  return { onChange, slider, touch };
}

describe('Slider', () => {
  // The thumb glides with Animated.timing; fake timers let it finish before Jest tears down.
  beforeEach(() => {
    mockReduceMotion(false);
    jest.useFakeTimers();
  });
  afterEach(async () => {
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([false, true])(
    'Reduce Motion %s: a typed value moves the thumb over short, or at once',
    async (reduced) => {
      mockReduceMotion(reduced);
      const timing = jest.spyOn(Animated, 'timing');
      const at = (index: number) => (
        <Slider steps={11} index={index} onChange={jest.fn()} accessibilityLabel="S" valueText="" />
      );
      const view = await renderThemed(at(0));
      timing.mockClear();
      await view.rerender(<ThemeProvider scheme="light">{at(5)}</ThemeProvider>);
      expect(timing.mock.calls.map(([, c]) => [c.toValue, c.duration])).toEqual(
        reduced ? [] : [[0.5, durations.short]],
      );
    },
  );

  it('a tap on the track picks that position, on release (WCAG 2.5.7)', async () => {
    const { onChange, slider, touch } = await setup();
    await fireEvent(slider, 'responderGrant', touch(194, 500));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent(slider, 'responderRelease', touch(196, 502));
    expect(onChange).toHaveBeenCalledWith(6);
  });

  it('a horizontal drag follows the finger', async () => {
    const { onChange, slider, touch } = await setup(2);
    await fireEvent(slider, 'responderGrant', touch(74, 500));
    await fireEvent(slider, 'responderMove', touch(164, 504));
    expect(onChange).toHaveBeenLastCalledWith(5);
    await fireEvent(slider, 'responderRelease', touch(164, 504));
  });

  it('a vertical swipe over the slider (scrolling the page) changes nothing', async () => {
    const { onChange, slider, touch } = await setup();
    await fireEvent(slider, 'responderGrant', touch(194, 900));
    await fireEvent(slider, 'responderMove', touch(198, 700));
    await fireEvent(slider, 'responderRelease', touch(200, 400));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is adjustable, read in words, and steps one position per screen-reader action', async () => {
    const { onChange, slider } = await setup(3);
    expect(slider).toHaveProp('accessibilityRole', 'adjustable');
    expect(slider).toHaveProp('accessibilityValue', { text: 'Not set' });
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(4);
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it.each(['light', 'dark'] as const)(
    'track border.control, fill primary in %s',
    async (scheme) => {
      await setup(3, scheme);
      const c = colors[scheme];
      expect(screen.getByTestId('slider-track')).toHaveStyle({
        backgroundColor: c['border.control'],
      });
      expect(screen.getByTestId('slider-fill')).toHaveStyle({ backgroundColor: c.primary });
      expect(screen.getByTestId('slider-thumb')).toHaveStyle({ borderColor: c.primary });
    },
  );

  it('untouched shows no thumb and no fill', async () => {
    await setup(null);
    expect(screen.queryByTestId('slider-thumb')).toBeNull();
    expect(screen.queryByTestId('slider-fill')).toBeNull();
  });
});

describe('nearestIndex', () => {
  const scale = [0, 500, 1000, 2000];
  it('clamps, snaps to the nearest step, and ties go to the lower step', () => {
    expect(nearestIndex(scale, -5)).toBe(0);
    expect(nearestIndex(scale, 9000)).toBe(3);
    expect(nearestIndex(scale, 700)).toBe(1);
    expect(nearestIndex(scale, 750)).toBe(1);
    expect(nearestIndex(scale, 1600)).toBe(3);
  });
});
