import { colors } from '@paisaroll/design-tokens';
import { act, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { Skeleton, SkeletonBlock, ThemeProvider } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

describe('Skeleton', () => {
  afterEach(() => jest.restoreAllMocks());

  it('announces one busy label and hides the blocks', async () => {
    mockReduceMotion(true);
    await renderThemed(
      <Skeleton accessibilityLabel="Loading">
        <SkeletonBlock height={24} />
        <SkeletonBlock height={80} radius="xl" />
      </Skeleton>,
    );
    const container = screen.getByLabelText('Loading');
    expect(container).toBeBusy();
    expect(container).toHaveProp('accessible', true);
    expect(screen.getAllByTestId('skeleton-block')[0]).toHaveStyle({
      backgroundColor: colors.light.tint,
      height: 24,
    });
  });

  it('pulses only when Reduce Motion is off, and stops when it is turned on live', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    const setting = mockReduceMotion(false);
    await renderThemed(<SkeletonBlock height={24} />, 'dark');
    expect(screen.getByTestId('skeleton-block')).toHaveStyle({ backgroundColor: colors.dark.tint });
    expect(loop).toHaveBeenCalledTimes(1);
    const stop = jest.spyOn(loop.mock.results[0]!.value as Animated.CompositeAnimation, 'stop');

    await act(async () => setting.change(true));
    expect(stop).toHaveBeenCalled();
    expect(loop).toHaveBeenCalledTimes(1);
  });
});

describe('SkeletonBlock paused', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not pulse while paused, and pulses again when resumed', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    mockReduceMotion(false);
    const view = await renderThemed(<SkeletonBlock height={24} paused />);
    await act(async () => undefined);
    expect(loop).not.toHaveBeenCalled();

    await view.rerender(
      <ThemeProvider scheme="light">
        <SkeletonBlock height={24} />
      </ThemeProvider>,
    );
    expect(loop).toHaveBeenCalledTimes(1);
    const stop = jest.spyOn(loop.mock.results[0]!.value as Animated.CompositeAnimation, 'stop');

    await view.rerender(
      <ThemeProvider scheme="light">
        <SkeletonBlock height={24} paused />
      </ThemeProvider>,
    );
    expect(stop).toHaveBeenCalled();
    expect(loop).toHaveBeenCalledTimes(1);
  });
});
