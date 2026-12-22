import { act, screen, within } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { CoinGlyph, resetToastForTests, showToast, ToastHost } from '../src';
import { drawn, writing } from './art';
import { mockReduceMotion, renderThemed } from './utils';

const HIDDEN = { includeHiddenElements: true };
afterEach(() => {
  jest.restoreAllMocks();
  resetToastForTests();
});

// direction-ac.md §2 rule 6 and §3.6; motion-haptics.md §5 "Coins earned".
describe('CoinGlyph', () => {
  it.each([16, 20, 24, 48] as const)(
    'is drawn %i square, hidden from screen readers',
    async (size) => {
      await renderThemed(<CoinGlyph size={size} testID="coin" />);
      expect(screen.queryByTestId('coin')).toBeNull();
      expect(screen.getByTestId('coin', HIDDEN)).toHaveStyle({ width: size, height: size });
    },
  );

  it.each(['light', 'dark'] as const)(
    'has no digit, letter or currency sign on it, in %s',
    async (scheme) => {
      await renderThemed(<CoinGlyph size={48} />, scheme);
      expect(writing()).toEqual([]);
    },
  );

  it('is one flat disc and one leaf: no rim, gloss or star', async () => {
    await renderThemed(<CoinGlyph size={48} />);
    const types = drawn().map(({ type }) => type);
    expect(types.filter((x) => x === 'RNSVGCircle')).toHaveLength(1);
    expect(types.filter((x) => x === 'RNSVGPath')).toHaveLength(1);
    expect(drawn().filter(({ props }) => props.stroke != null)).toEqual([]);
  });

  it('on a toast it is shown still: only the toast moves', async () => {
    mockReduceMotion(false);
    await renderThemed(<ToastHost />);
    const timing = jest.spyOn(Animated, 'timing');
    await act(async () => showToast('+10 coins'));
    const plain = timing.mock.calls.length;
    timing.mockClear();
    await act(async () => showToast('+10 coins', undefined, <CoinGlyph size={24} />));
    expect(within(screen.getByTestId('toast')).getByTestId('coin-glyph', HIDDEN)).toBeOnTheScreen();
    expect(timing).toHaveBeenCalledTimes(plain);
  });
});
