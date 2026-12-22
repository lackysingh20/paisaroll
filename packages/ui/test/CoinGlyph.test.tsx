import { durations } from '@paisaroll/design-tokens';
import { act, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { CoinGlyph, resetToastForTests, showToast, ToastHost } from '../src';
import { writing } from './art';
import { mockReduceMotion, renderThemed } from './utils';

const HIDDEN = { includeHiddenElements: true };
afterEach(() => {
  jest.restoreAllMocks();
  resetToastForTests();
});

// art-direction.md §4.3 (A11); motion-haptics.md §5 "Coins earned".
describe('CoinGlyph', () => {
  it.each([16, 24, 48] as const)('is drawn %i square, hidden from screen readers', async (size) => {
    await renderThemed(<CoinGlyph size={size} testID="coin" />);
    expect(screen.queryByTestId('coin')).toBeNull();
    expect(screen.getByTestId('coin', HIDDEN)).toHaveStyle({ width: size, height: size });
  });

  it.each(['light', 'dark'] as const)('has nothing written on it, in %s', async (scheme) => {
    await renderThemed(<CoinGlyph size={48} shine />, scheme);
    expect(writing()).toEqual([]);
  });

  it('is still unless it was just earned', async () => {
    mockReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    await renderThemed(<CoinGlyph size={24} testID="coin" />);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.queryByTestId('coin-shine', HIDDEN)).toBeNull();
  });

  it('on a toast, one shine crosses it over medium', async () => {
    mockReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    const loop = jest.spyOn(Animated, 'loop');
    await renderThemed(<ToastHost />);
    await act(async () => showToast('+10 coins', undefined, <CoinGlyph size={24} shine />));
    expect(screen.getByTestId('coin-shine', HIDDEN)).toBeOnTheScreen();
    expect(timing.mock.calls.filter(([, c]) => c.duration === durations.medium)).toHaveLength(1);
    expect(loop).not.toHaveBeenCalled();
  });

  it('Reduce Motion: no shine at all', async () => {
    mockReduceMotion(true);
    const timing = jest.spyOn(Animated, 'timing');
    await renderThemed(<CoinGlyph size={24} shine />);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.queryByTestId('coin-shine', HIDDEN)).toBeNull();
  });
});
