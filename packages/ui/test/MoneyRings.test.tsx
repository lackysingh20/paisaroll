/** The money level as rings: direction-ac.md §2–3.1 and §3.4; motion-haptics.md §6.3 and §8. */
import { colors, darkPalette } from '@paisaroll/design-tokens';
import { act, screen } from '@testing-library/react-native';
import { AppState, Dimensions, processColor, StyleSheet, View } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';

import { MoneyRings, ThemeProvider, type MoneyRingsProps } from '../src';
import { mockReduceMotion, renderThemed } from './utils';

// An SVG path drops the prop Reanimated keeps its animated values in under Jest; this keeps it.
jest.mock('react-native-svg', () => {
  const { cloneElement } = jest.requireActual<typeof import('react')>('react');
  const svg = jest.requireActual<typeof import('react-native-svg')>('react-native-svg');
  class Path extends svg.Path {
    render() {
      const { jestAnimatedProps } = this.props as { jestAnimatedProps?: unknown };
      return cloneElement(super.render() as React.ReactElement<{ jestAnimatedProps?: unknown }>, {
        jestAnimatedProps,
      });
    }
  }
  return { ...svg, __esModule: true, Path };
});

type Stage = MoneyRingsProps['stage'];
interface HostView {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void;
}

const HIDDEN = { includeHiddenElements: true };
const rings = (props: Partial<MoneyRingsProps> = {}) => (
  <MoneyRings
    stage="grinder"
    size="lg"
    a11yLabel="You are The Grinder."
    testID="rings"
    {...props}
  />
);
const all = (id: string) => screen.queryAllByTestId(id, HIDDEN);
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** Reanimated types its test helper without arguments. */
const opacity = (id: string) =>
  (getAnimatedStyle as unknown as (view: unknown) => { opacity: number })(
    screen.getByTestId(id, HIDDEN),
  ).opacity;

/** What an animated path shows now: its props, with the animated ones on top. */
function shown(node: ReturnType<typeof screen.getByTestId>) {
  const animated = node.props.jestAnimatedProps as { value: Record<string, unknown> } | undefined;
  return { ...node.props, ...animated?.value } as { strokeDashoffset: number; opacity: number };
}
const drawn = (id: string) =>
  all(id).filter((n) => shown(n).opacity === 1 && Math.abs(shown(n).strokeDashoffset) < 0.01);
const started = (id: string) => all(id).filter((n) => shown(n).opacity === 1);

/** An arc's ring (its radius) and where it starts and ends, in degrees clockwise from 12 o'clock. */
function arc(node: ReturnType<typeof screen.getByTestId>, box = 240) {
  const [x1, y1, r, , , , , x2, y2] = (node.props.d as string)
    .match(/-?\d+(\.\d+)?/g)!
    .map(Number) as number[];
  const angle = (x: number, y: number) =>
    ((Math.atan2(x - box / 2, box / 2 - y) * 180) / Math.PI + 360) % 360;
  return { r: r!, from: angle(x1!, y1!), to: angle(x2!, y2!) };
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const STAGES: [Stage, number][] = [
  ['no_quiz', 0],
  ['rookie', 2],
  ['grinder', 8],
  ['strategist', 12],
  ['money_master', 16],
  ['high_roller', 20],
];

describe('the rings', () => {
  it.each(STAGES)('%s: its arcs are filled, the rest are empty', async (stage, filled) => {
    for (const size of ['sm', 'lg'] as const) {
      await renderThemed(rings({ stage, size }));
      expect(all('plank-built')).toHaveLength(filled);
      expect(all('plank')).toHaveLength(20 - filled);
      expect(all('plank-new')).toHaveLength(0);
      expect(all('plank-next')).toHaveLength(0);
      expect(all('rings-tick')).toHaveLength(0);
      await screen.unmount();
    }
  });

  // Device tests can't see the arcs, which aren't views, so the drawing says whether any is filled.
  it('have an ID that tells empty rings from filled ones', async () => {
    await renderThemed(rings({ stage: 'no_quiz' }));
    expect(all('rings-empty')).toHaveLength(1);
    expect(all('rings-built')).toHaveLength(0);
    await screen.unmount();
    await renderThemed(rings({ stage: 'rookie' }));
    expect(all('rings-empty')).toHaveLength(0);
    expect(all('rings-built')).toHaveLength(1);
  });

  it('fill from the inner ring outward, clockwise from 12 o’clock', async () => {
    await renderThemed(rings({ stage: 'high_roller' }));
    const arcs = all('plank-built').map((n) => arc(n));
    const radii = arcs.map((a) => a.r);
    expect(new Set(radii).size).toBe(5);
    expect([...radii].sort((a, b) => a - b)).toEqual(radii);
    arcs.forEach(({ from, to }, i) => {
      const quarter = 90 * (i % 4);
      expect(from).toBeGreaterThan(quarter);
      expect(to).toBeGreaterThan(from);
      expect(to).toBeLessThan(quarter + 90);
    });
  });

  it.each([
    ['sm', 120, 5],
    ['lg', 240, 8],
  ] as const)('%s is %d dp, with a stroke of %d', async (size, box, stroke) => {
    await renderThemed(rings({ size }));
    expect(StyleSheet.flatten(screen.getByTestId('rings').props.style)).toMatchObject({
      width: box,
      height: box,
    });
    expect(all('plank-built')[0]).toHaveProp('strokeWidth', stroke);
    // Nothing is cut off at the edge.
    expect(arc(all('plank').at(-1)!, box).r + stroke / 2).toBeLessThanOrEqual(box / 2);
  });

  it.each(['light', 'dark'] as const)(
    '%s: the level’s own ring is primary, those passed are lighter, empty arcs are tint',
    async (scheme) => {
      await renderThemed(rings({ stage: 'strategist' }), scheme);
      const paint = (id: string) =>
        all(id).map((n) => [n.props.stroke.payload, n.props.strokeOpacity ?? 1]);
      const ink = (name: 'primary' | 'primary.light' | 'tint' | 'surface.raised') =>
        processColor(name === 'surface.raised' ? darkPalette[name] : colors[scheme][name]);
      const built = paint('plank-built');
      expect(built.slice(0, 8)).toEqual(Array(8).fill([ink('primary.light'), 0.7]));
      expect(built.slice(8)).toEqual(Array(4).fill([ink('primary'), 1]));
      const empty = ink(scheme === 'dark' ? 'surface.raised' : 'tint');
      expect(paint('plank')).toEqual(Array(8).fill([empty, 1]));
    },
  );

  it('is one image with its words, and draws no text', async () => {
    await renderThemed(rings({ highlightNext: true }));
    const image = screen.getByTestId('rings');
    expect(image).toHaveProp('accessible', true);
    expect(image).toHaveProp('accessibilityRole', 'image');
    expect(image).toHaveProp('accessibilityLabel', 'You are The Grinder.');
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/"type":"(Text|RNSVGText|RNSVGTSpan)"/);
    expect(image).toHaveTextContent('');
  });
});

describe('the next arc', () => {
  it('is outlined: it fades in once, over 450 ms, and stays', async () => {
    await renderThemed(rings({ highlightNext: true }));
    expect(all('plank-next')).toHaveLength(1);
    expect(all('plank')).toHaveLength(12);
    expect(opacity('plank-next')).toBe(0);
    await wait(150);
    expect(opacity('plank-next')).toBeGreaterThan(0);
    expect(opacity('plank-next')).toBeLessThan(1);
    await wait(320);
    expect(opacity('plank-next')).toBe(1);
    await wait(2000);
    expect(opacity('plank-next')).toBe(1);
  });

  it('is not outlined at the top level', async () => {
    await renderThemed(rings({ stage: 'high_roller', highlightNext: true }));
    expect(all('plank-next')).toHaveLength(0);
  });
});

describe('the level-up (direction-ac.md §3.4)', () => {
  const HEADING = 450;
  const FILL = 1000;
  const GLOW = 450;
  const TICK = 300;

  it('fills from the old arcs to the new ones, one after another, within 1000 ms', async () => {
    await renderThemed(rings({ levelUpFrom: 'grinder', stage: 'strategist' }));
    expect(all('plank-built')).toHaveLength(8);
    expect(all('plank-new')).toHaveLength(4);
    await wait(HEADING - 20);
    expect(started('plank-new')).toHaveLength(0);
    const counts: number[] = [];
    for (let ms = 0; ms < FILL + 40; ms += 20) {
      await wait(20);
      counts.push(drawn('plank-new').length);
      // Each arc waits for the one before it.
      expect(started('plank-new').length - drawn('plank-new').length).toBeLessThanOrEqual(1);
      expect(all('plank-new').slice(0, counts.at(-1))).toEqual(drawn('plank-new'));
    }
    expect(new Set(counts)).toEqual(new Set([0, 1, 2, 3, 4]));
  });

  it('the biggest jump takes no longer', async () => {
    await renderThemed(rings({ levelUpFrom: 'rookie', stage: 'high_roller' }));
    expect(all('plank-built')).toHaveLength(2);
    expect(all('plank-new')).toHaveLength(18);
    await wait(HEADING + FILL + 40);
    expect(drawn('plank-new')).toHaveLength(18);
  });

  it('then the closed ring glows once, then the tick draws in, then it says so once', async () => {
    const onEnd = jest.fn();
    await renderThemed(rings({ levelUpFrom: 'grinder', stage: 'strategist', onLevelUpEnd: onEnd }));
    await wait(HEADING + FILL - 40);
    expect(opacity('rings-glow')).toBe(0);
    await wait(40 + GLOW / 3);
    expect(opacity('rings-glow')).toBeGreaterThan(0);
    expect(started('rings-tick')).toHaveLength(0);
    await wait((2 * GLOW) / 3 + TICK / 3);
    expect(opacity('rings-glow')).toBeCloseTo(0);
    expect(started('rings-tick')).toHaveLength(1);
    expect(drawn('rings-tick')).toHaveLength(0);
    expect(onEnd).not.toHaveBeenCalled();
    await wait((2 * TICK) / 3 + 60);
    expect(drawn('rings-tick')).toHaveLength(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    await wait(3000);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(opacity('rings-glow')).toBeCloseTo(0);
  });

  it('the glow is on the ring that just closed', async () => {
    await renderThemed(rings({ levelUpFrom: 'grinder', stage: 'money_master' }));
    const glow = JSON.stringify(screen.toJSON()).match(/"r":([\d.]+)/)!;
    expect(Number(glow[1])).toBeCloseTo(arc(all('plank-new').at(-1)!).r);
  });

  it('the outer ring’s glow isn’t cut off', async () => {
    await renderThemed(rings({ levelUpFrom: 'money_master', stage: 'high_roller' }));
    const [svg] = screen.getByTestId('rings-glow', HIDDEN).children as { props: object }[];
    const { bbWidth } = svg!.props as { bbWidth: number };
    const glow = JSON.stringify(screen.toJSON()).match(
      /"strokeWidth":([\d.]+),[^{}]*"r":([\d.]+)/,
    )!;
    expect(bbWidth / 2).toBeGreaterThanOrEqual(Number(glow[2]) + Number(glow[1]) / 2);
  });

  it('Reduce Motion: the final frame fades in, without a glow, and it says so once', async () => {
    mockReduceMotion(true);
    const onEnd = jest.fn();
    await renderThemed(rings({ levelUpFrom: 'rookie', stage: 'high_roller', onLevelUpEnd: onEnd }));
    await wait(100);
    expect(drawn('plank-new')).toHaveLength(18);
    expect(drawn('rings-tick')).toHaveLength(1);
    expect(opacity('rings-new')).toBeGreaterThan(0);
    expect(opacity('rings-new')).toBeLessThan(1);
    expect(opacity('rings-glow')).toBeCloseTo(0);
    expect(onEnd).not.toHaveBeenCalled();
    await wait(260);
    expect(opacity('rings-new')).toBe(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('Reduce Motion turned on or off part-way: it settles, and still says so once', async () => {
    for (const first of [false, true]) {
      const setting = mockReduceMotion(first);
      const onEnd = jest.fn();
      await renderThemed(
        rings({ levelUpFrom: 'rookie', stage: 'high_roller', onLevelUpEnd: onEnd }),
      );
      await wait(first ? 100 : 700);
      await act(async () => setting.change(!first));
      await wait(16);
      expect(drawn('plank-new')).toHaveLength(18);
      expect(opacity('rings-new')).toBe(1);
      await wait(3000);
      expect(onEnd).toHaveBeenCalledTimes(1);
      await screen.unmount();
    }
  });

  it('never plays for a level-down, or no change', async () => {
    const onEnd = jest.fn();
    for (const levelUpFrom of ['strategist', 'grinder'] as const) {
      await renderThemed(rings({ levelUpFrom, stage: 'grinder', onLevelUpEnd: onEnd }));
      await wait(3000);
      expect(all('plank-new')).toHaveLength(0);
      expect(all('rings-tick')).toHaveLength(0);
      await screen.unmount();
    }
    expect(onEnd).not.toHaveBeenCalled();
  });
});

describe('when it can’t be seen (motion-haptics.md §6.3)', () => {
  const props = { levelUpFrom: 'rookie', stage: 'money_master' } as const;
  const themed = (more: Partial<MoneyRingsProps>) => (
    <ThemeProvider scheme="light">{rings({ ...props, ...more })}</ThemeProvider>
  );

  it('settles when paused, and never replays', async () => {
    await renderThemed(rings(props));
    await wait(700);
    expect(drawn('plank-new').length).toBeLessThan(14);
    await screen.rerender(themed({ paused: true }));
    await wait(16);
    expect(drawn('plank-new')).toHaveLength(14);
    expect(drawn('rings-tick')).toHaveLength(1);
    await screen.rerender(themed({ paused: false }));
    await wait(100);
    expect(drawn('plank-new')).toHaveLength(14);
  });

  it('settles when the app goes to the background', async () => {
    let setAppState!: (state: AppStateStatus) => void;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, handler) => {
      if (event === 'change') setAppState = handler as typeof setAppState;
      return { remove: jest.fn() } as never;
    });
    await renderThemed(rings(props));
    await wait(700);
    await act(async () => setAppState('background'));
    await wait(16);
    expect(drawn('plank-new')).toHaveLength(14);
  });

  it('settles when it is scrolled out of view', async () => {
    const { height } = Dimensions.get('window');
    let y = height - 100;
    const measure = jest
      .spyOn(View.prototype as unknown as HostView, 'measureInWindow')
      .mockImplementation((callback) => callback(0, y, 240, 240));
    await renderThemed(rings(props));
    await wait(700);
    expect(measure).toHaveBeenCalled();
    expect(drawn('plank-new').length).toBeLessThan(14); // partly in view: it goes on
    y = height + 10;
    await wait(300);
    // Already a mock in React Native's test setup, so restoreAllMocks leaves ours in place.
    measure.mockReset();
    expect(drawn('plank-new')).toHaveLength(14);
  });
});
