/** The bridge drawn in code: art-direction.md §2–3 and §6.2; motion-haptics.md §6.2–6.3 and §8. */
import { ThemeProvider } from '@paisaroll/ui';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet, View } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';

import { BridgeScene, type BridgeSceneProps, type BridgeStage } from './BridgeScene';

interface HostView {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void;
}

let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));

const draw = (props: Partial<BridgeSceneProps> = {}) => (
  <ThemeProvider scheme="light">
    <BridgeScene stage="grinder" a11yLabel="You are The Grinder." testID="scene" {...props} />
  </ThemeProvider>
);
const HIDDEN = { includeHiddenElements: true };
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** Reanimated types its test helper without arguments. */
const styleOf = getAnimatedStyle as unknown as (view: unknown) => {
  opacity: number;
  transform: { translateX?: string; translateY: number }[];
};
const count = (id: string) => screen.queryAllByTestId(id, HIDDEN).length;
const news = () => screen.queryAllByTestId('plank-new').map(styleOf);
/** New planks lying in place. */
const settled = () => news().filter((s) => s.opacity > 0.999).length;
const opacity = (id: string) => styleOf(screen.getByTestId(id, HIDDEN)).opacity;
const reduceMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = true;
  reduceMotion(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const STAGES: [BridgeStage, number][] = [
  ['no_quiz', 8],
  ['rookie', 2],
  ['grinder', 8],
  ['strategist', 12],
  ['money_master', 16],
  ['high_roller', 20],
];
const OBSTACLES = [
  'deficit',
  'essentials',
  'debt',
  'health',
  'term',
  'emergency',
  'investing',
  'lifestyle',
  'unplanned',
] as const;

describe('the scene', () => {
  it.each(STAGES)('%s: its planks are built, the rest are outlines', async (stage, built) => {
    await render(draw({ stage }));
    expect(count('plank-built')).toBe(built);
    expect(count('plank')).toBe(20 - built);
    expect(count('plank-new')).toBe(0);
    expect(count('plank-next')).toBe(0);
  });

  it('is 3:2 with 24-point corners, and one image with its words', async () => {
    await render(draw());
    const scene = screen.getByTestId('scene');
    expect(StyleSheet.flatten(scene.props.style)).toMatchObject({
      aspectRatio: 1.5,
      borderRadius: 24,
    });
    expect(scene).toHaveProp('accessibilityRole', 'image');
    expect(scene).toHaveProp('accessibilityLabel', 'You are The Grinder.');
  });

  it('he stands further along at each stage, and on the far bank at the last', async () => {
    const lefts: number[] = [];
    for (const stage of [
      'rookie',
      'grinder',
      'strategist',
      'money_master',
      'high_roller',
    ] as const) {
      await render(draw({ stage }));
      lefts.push(
        parseFloat(StyleSheet.flatten(screen.getByTestId('character-spot').props.style).left),
      );
      await screen.unmount();
    }
    expect([...lefts].sort((a, b) => a - b)).toEqual(lefts);
    expect(new Set(lefts).size).toBe(5);
  });

  it.each(OBSTACLES)('%s has its own prop', async (obstacle) => {
    await render(draw({ obstacle }));
    expect(count(`obstacle-${obstacle}`)).toBe(1);
    expect(screen.queryAllByTestId(/^obstacle-/, HIDDEN)).toHaveLength(1);
  });

  it('no obstacle, no prop', async () => {
    await render(draw({ stage: 'high_roller', obstacle: null }));
    expect(screen.queryAllByTestId(/^obstacle-/, HIDDEN)).toHaveLength(0);
  });

  it.each(STAGES)('%s: no text, so no digit, and no plank count in the label', async (stage) => {
    await render(draw({ stage, obstacle: 'unplanned', highlightNext: true }));
    await wait(3000);
    // Any host text, React Native's or SVG's.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/"type":"(Text|RNSVGText|RNSVGTSpan)"/);
    expect(screen.getByTestId('scene')).toHaveTextContent('');
    expect(screen.getByTestId('scene').props.accessibilityLabel).not.toMatch(/\d|plank/i);
  });
});

describe('the next plank', () => {
  it('fades in once, over 450 ms, and stays', async () => {
    await render(draw({ highlightNext: true }));
    expect(count('plank-next')).toBe(1);
    expect(opacity('plank-next')).toBe(0);
    await wait(150);
    expect(opacity('plank-next')).toBeGreaterThan(0);
    expect(opacity('plank-next')).toBeLessThan(1);
    await wait(320);
    expect(opacity('plank-next')).toBe(1);
    await wait(2000);
    expect(opacity('plank-next')).toBe(1);
  });

  it('is not shown once he is across', async () => {
    await render(draw({ stage: 'high_roller', highlightNext: true }));
    expect(count('plank-next')).toBe(0);
  });
});

describe('the level-up build', () => {
  it('runs from the old planks to the new ones, 70 ms apart, each dropping 8 dp', async () => {
    await render(draw({ from: 'grinder', stage: 'strategist' }));
    expect(count('plank-built')).toBe(8);
    expect(news()).toHaveLength(4);
    expect(news().map((s) => s.opacity)).toEqual([0, 0, 0, 0]);
    expect(news()[0]!.transform[0]!.translateY).toBe(-8);
    // It waits for the heading (§6.2), then starts.
    await wait(590);
    expect(news()[0]!.opacity).toBe(0);
    await wait(60);
    expect(news()[0]!.opacity).toBeGreaterThan(0);
    expect(news()[1]!.opacity).toBe(0);
    await wait(70);
    expect(news()[1]!.opacity).toBeGreaterThan(0);
    expect(news()[2]!.opacity).toBe(0);
    await wait(420);
    expect(settled()).toBe(4);
    expect(news()[3]!.transform[0]!.translateY).toBeCloseTo(0);
  });

  it('the biggest jump is one by one too, and done within 1000 ms of the first', async () => {
    await render(draw({ from: 'rookie', stage: 'high_roller' }));
    expect(news()).toHaveLength(18);
    await wait(600);
    expect(settled()).toBe(0);
    await wait(450);
    expect(settled()).toBeGreaterThan(0);
    expect(settled()).toBeLessThan(18);
    await wait(570);
    expect(settled()).toBe(18);
  });

  it('he walks from the old last plank to the new one', async () => {
    await render(draw({ from: 'grinder', stage: 'strategist' }));
    const away = () =>
      parseFloat(styleOf(screen.getByTestId('character-walk')).transform[0]!.translateX!);
    const start = away();
    expect(start).toBeLessThan(0);
    await wait(900);
    expect(away()).toBeGreaterThan(start);
    await wait(400);
    expect(away()).toBeCloseTo(0);
  });

  it('then highlights the next plank', async () => {
    await render(draw({ from: 'grinder', stage: 'strategist', highlightNext: true }));
    await wait(1100);
    expect(opacity('plank-next')).toBe(0);
    await wait(500);
    expect(opacity('plank-next')).toBe(1);
  });

  it('Reduce Motion: the final state at once', async () => {
    reduceMotion(true);
    await render(draw({ from: 'rookie', stage: 'money_master', highlightNext: true }));
    await wait(16);
    expect(settled()).toBe(14);
    expect(opacity('plank-next')).toBe(1);
  });

  it('settles when its screen loses focus, and never replays', async () => {
    const props = { from: 'rookie', stage: 'money_master' } as const;
    await render(draw(props));
    await wait(800);
    expect(settled()).toBeLessThan(14);
    mockFocused = false;
    await screen.rerender(draw(props));
    await wait(16);
    expect(settled()).toBe(14);
    mockFocused = true;
    await screen.rerender(draw(props));
    await wait(100);
    expect(settled()).toBe(14);
  });

  it('settles when it is scrolled out of view', async () => {
    const { height } = Dimensions.get('window');
    let y = height - 100;
    const measure = jest
      .spyOn(View.prototype as unknown as HostView, 'measureInWindow')
      .mockImplementation((callback) => callback(0, y, 300, 200));
    await render(draw({ from: 'rookie', stage: 'money_master' }));
    await wait(700);
    expect(measure).toHaveBeenCalled();
    expect(settled()).toBeLessThan(14); // partly in view: it goes on
    y = height + 10;
    await wait(300);
    // Already a mock in React Native's test setup, so restoreAllMocks leaves ours in place.
    measure.mockReset();
    expect(settled()).toBe(14);
  });
});

describe('a new obstacle', () => {
  it('crossfades: the old one goes out as the new one comes in', async () => {
    await render(draw({ obstacle: 'debt' }));
    await wait(1000);
    expect(opacity('obstacle-debt')).toBe(1);
    await screen.rerender(draw({ obstacle: 'health' }));
    await wait(100);
    for (const id of ['obstacle-debt', 'obstacle-health']) {
      expect(opacity(id)).toBeGreaterThan(0);
      expect(opacity(id)).toBeLessThan(1);
    }
    await wait(250);
    expect(opacity('obstacle-health')).toBe(1);
    expect(count('obstacle-debt')).toBe(0);
  });

  it('Reduce Motion: it changes at once', async () => {
    reduceMotion(true);
    await render(draw({ obstacle: 'debt' }));
    await wait(16);
    await screen.rerender(draw({ obstacle: 'health' }));
    await wait(16);
    expect(count('obstacle-debt')).toBe(0);
    expect(opacity('obstacle-health')).toBe(1);
  });
});
