import { ThemeProvider } from '@paisaroll/ui';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Slider } from './Slider';

/** A 328-wide slider with 11 positions: x = 14 + 30 × index. */
async function setup(index: number | null = null) {
  const onChange = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <Slider
        steps={11}
        index={index}
        onChange={onChange}
        accessibilityLabel="Salary"
        valueText="Not set"
        testID="slider"
      />
    </ThemeProvider>,
  );
  const slider = screen.getByTestId('slider');
  await fireEvent(slider, 'layout', { nativeEvent: { layout: { width: 328, height: 48 } } });
  const touch = (pageX: number, pageY: number, locationX = pageX) => ({
    nativeEvent: { pageX, pageY, locationX },
  });
  return { onChange, slider, touch };
}

describe('Slider gestures', () => {
  // The thumb glides with Animated.timing; fake timers let it finish before Jest tears down.
  beforeEach(() => jest.useFakeTimers());
  afterEach(async () => {
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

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

  it('when the page scroll takes the gesture over, nothing is picked', async () => {
    const { onChange, slider, touch } = await setup();
    await fireEvent(slider, 'responderGrant', touch(194, 900));
    await fireEvent(slider, 'responderTerminate', touch(194, 880));
    expect(onChange).not.toHaveBeenCalled();
  });
});
