/** `<Lottie>`: motion-haptics.md §9 rules 3–5 and §10; art-direction.md §2.4. */
import { act, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AppState, StyleSheet, type AppStateStatus } from 'react-native';

import { Lottie, ThemeProvider, type LottieSource } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

const themed = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;

const mockPlayer = { play: jest.fn(), pause: jest.fn(), resume: jest.fn() };
jest.mock('lottie-react-native', () => {
  const { useImperativeHandle } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function MockLottieView({ ref, ...props }: { ref: never }) {
    useImperativeHandle(ref, () => mockPlayer as never);
    return <View {...props} />;
  }
  return { __esModule: true, default: MockLottieView };
});

/** Two seconds at 30 frames a second, twice as wide as high. */
const source: LottieSource = {
  v: '5.5.9',
  fr: 30,
  ip: 0,
  op: 60,
  w: 200,
  h: 100,
  assets: [],
  layers: [],
};
const player = () => screen.getByTestId('art', { includeHiddenElements: true });
const finish = (isCancelled = false) =>
  act(async () => player().props.onAnimationFinish(isCancelled));

let setAppState: (state: AppStateStatus) => void;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, handler) => {
    if (event === 'change') setAppState = handler as typeof setAppState;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => jest.restoreAllMocks());

describe('Lottie', () => {
  it('plays once, from the first frame to the last, and then rests', async () => {
    mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} testID="art" />);
    expect(player().props).toMatchObject({ loop: false, autoPlay: false });
    expect(mockPlayer.play.mock.calls).toEqual([[0, 60]]);
    await finish();
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('plays as many times as asked', async () => {
    mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} plays={2} testID="art" />);
    await finish();
    expect(mockPlayer.play).toHaveBeenCalledTimes(2);
    await finish();
    expect(mockPlayer.play).toHaveBeenCalledTimes(2);
  });

  it('never loops forever: it settles within 5 s whatever it is asked', async () => {
    mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} plays={Infinity} testID="art" />);
    for (let i = 0; i < 5; i++) await finish();
    expect(mockPlayer.play).toHaveBeenCalledTimes(2);
  });

  it('an interrupted play does not count as finished', async () => {
    mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} plays={2} testID="art" />);
    await finish(true);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('shows its last frame, still, under Reduce Motion', async () => {
    mockReduceMotion(true);
    await renderThemed(<Lottie source={source} size={24} testID="art" />);
    expect(player().props.progress).toBeCloseTo(59 / 60);
    expect(mockPlayer.play).not.toHaveBeenCalled();
  });

  it('shows `stillFrame` instead when the last frame says little', async () => {
    mockReduceMotion(true);
    await renderThemed(<Lottie source={source} size={24} stillFrame={15} testID="art" />);
    expect(player().props.progress).toBe(0.25);
  });

  it('goes still when Reduce Motion is turned on while it plays', async () => {
    const setting = mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} testID="art" />);
    await act(async () => setting.change(true));
    expect(player().props.progress).toBeCloseTo(59 / 60);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('pauses while off-screen and carries on from there', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(<Lottie source={source} size={24} testID="art" />);
    await view.rerender(themed(<Lottie source={source} size={24} paused testID="art" />));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    await view.rerender(themed(<Lottie source={source} size={24} testID="art" />));
    expect(mockPlayer.resume).toHaveBeenCalledTimes(1);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('does not start while off-screen', async () => {
    mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} paused testID="art" />);
    expect(mockPlayer.play).not.toHaveBeenCalled();
  });

  it('pauses in the background, and does not replay once finished', async () => {
    mockReduceMotion(false);
    await renderThemed(<Lottie source={source} size={24} testID="art" />);
    await act(async () => setAppState('background'));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    await act(async () => setAppState('active'));
    expect(mockPlayer.resume).toHaveBeenCalledTimes(1);
    await finish();
    await act(async () => setAppState('background'));
    await act(async () => setAppState('active'));
    expect(mockPlayer.resume).toHaveBeenCalledTimes(1);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it('is decorative without a label, an image with one; keeps the source’s shape', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(<Lottie source={source} size={24} testID="art" />);
    expect(screen.queryByTestId('art')).toBeNull();
    expect(StyleSheet.flatten(player().props.style)).toMatchObject({ width: 24, aspectRatio: 2 });
    await view.rerender(
      themed(<Lottie source={source} size={24} accessibilityLabel="Listening" testID="art" />),
    );
    expect(screen.getByRole('image', { name: 'Listening' })).toBeOnTheScreen();
  });
});
