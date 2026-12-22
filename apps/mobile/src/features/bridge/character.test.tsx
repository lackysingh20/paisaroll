/** The bridge's character: art-direction.md §3.1; motion-haptics.md §6.3 and §8. */
import { ThemeProvider } from '@paisaroll/ui';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';

import { Character, type CharacterMood } from './Character';

/** Reanimated types its test helper without arguments. */
const styleOf = getAnimatedStyle as unknown as (view: unknown) => {
  transform: [{ translateY: string }];
};
const HIDDEN = { includeHiddenElements: true };
const draw = (props: Partial<Parameters<typeof Character>[0]> = {}) => (
  <ThemeProvider scheme="light">
    <Character {...props} testID="him" />
  </ThemeProvider>
);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** How far up he is, as a percentage of his height. */
const lift = () => {
  const style = styleOf(screen.getByTestId('character-breath', HIDDEN));
  return -parseFloat(style.transform[0].translateY) || 0;
};

let setAppState: (state: AppStateStatus) => void;
const reduceMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);

beforeEach(() => {
  jest.useFakeTimers();
  reduceMotion(false);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, handler) => {
    if (event === 'change') setAppState = handler as typeof setAppState;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('Character', () => {
  it('breathes once, over 2 seconds, and then stands still', async () => {
    await render(draw());
    expect(lift()).toBe(0);
    await wait(1000);
    expect(lift()).toBeGreaterThan(1);
    await wait(1100);
    expect(lift()).toBeCloseTo(0);
    await wait(1000);
    expect(lift()).toBeCloseTo(0);
  });

  it('Reduce Motion: he never moves', async () => {
    reduceMotion(true);
    await render(draw());
    for (let i = 0; i < 5; i++) {
      await wait(400);
      expect(lift()).toBeCloseTo(0);
    }
  });

  it('stands still while paused, and does not start again afterwards', async () => {
    await render(draw({ paused: true }));
    await wait(1000);
    expect(lift()).toBeCloseTo(0);
    await screen.rerender(draw({ paused: false }));
    await wait(1000);
    expect(lift()).toBeCloseTo(0);
  });

  it('settles when the app goes to the background', async () => {
    await render(draw());
    await wait(1000);
    await act(async () => setAppState('background'));
    await wait(16);
    expect(lift()).toBeCloseTo(0);
    await act(async () => setAppState('active'));
    await wait(1000);
    expect(lift()).toBeCloseTo(0);
  });

  it('is decoration, and has no text', async () => {
    await render(draw());
    expect(screen.queryByTestId('him')).toBeNull();
    expect(screen.getByTestId('him', HIDDEN)).toHaveTextContent('');
  });

  it('draws each mood differently', async () => {
    const drawn = new Set<string>();
    for (const mood of ['idle', 'happy', 'thinking', 'proud'] satisfies CharacterMood[]) {
      await render(draw({ mood }));
      drawn.add(JSON.stringify(screen.toJSON()));
      await screen.unmount();
    }
    expect(drawn.size).toBe(4);
  });
});
