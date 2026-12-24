/**
 * Reduce Motion (motion-haptics.md §8), for each component of the app that runs an animation itself:
 * no slide or zoom, and a setting turned on part-way jumps to the end (§8.3) and never plays it again.
 * The kit's are tested in packages/ui/test; Badge (Medallion) and the quiz step in motion.test.tsx;
 * P-LevelUp in bridge/level-up.test.tsx.
 */
import { durations } from '@paisaroll/design-tokens';
import { Text, ThemeProvider } from '@paisaroll/ui';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { ReduceMotion } from 'react-native-reanimated';

import '@/core/i18n';

import type { BridgeCard } from './home/model/bridge';
import { GoalProgress } from './goals/ui/GoalProgress';
import { LevelCard } from './home/ui/LevelCard';
import { StoryCards, type Story } from './insights/ui/StoryCards';
import { Ladder } from './reveal/ui/Ladder';
import { PlanBars } from './reveal/ui/PlanBars';
import { RevealChecklist } from './reveal/ui/RevealChecklist';
import { SwipeRow } from './spends/ui/SwipeRow';

jest.mock('@/core/api/platform-fetch', () => ({
  platformFetch: jest.fn(async () => new Response(null, { status: 204 })),
}));
const mockSwipeable = jest.fn();
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockSwipeable(props);
    return null;
  },
}));

// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};
declare const __dirname: string;
const { readFileSync, readdirSync } = require('node:fs');

const themed = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;
const styles = (id: string | RegExp) =>
  screen
    .getAllByTestId(id, { includeHiddenElements: true })
    .map((n) => StyleSheet.flatten(n.props.style) as Record<string, unknown>);
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

let timing: jest.SpyInstance;
/** The phone's setting, which `change` turns on or off while the app is open. */
function phone(initial: boolean) {
  const listeners = new Set<(on: boolean) => void>();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(initial);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
    event: string,
    listener: (on: boolean) => void,
  ) => {
    if (event === 'reduceMotionChanged') listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  }) as never);
  return (on: boolean) => act(async () => listeners.forEach((l) => l(on)));
}
/** Animations start but never move, so a test sees them part-way. */
const hold = () =>
  timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() }));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true });
  timing = jest.spyOn(Animated, 'timing');
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('Ladder', () => {
  it('turned on while the rows light up: all lit at once', async () => {
    phone(false);
    hold();
    const view = await render(themed(<Ladder current="strategist" animate />));
    expect(styles('ladder-lit').map((s) => s.opacity)).toEqual([0, 0, 0]);
    await view.rerender(themed(<Ladder current="strategist" animate={false} />));
    expect(styles('ladder-lit').map((s) => s.opacity)).toEqual([1, 1, 1]);
  });
});

describe('PlanBars', () => {
  const rows = [{ key: 'essentials', label: 'Essentials', paise: 100 }] as never;
  const bar = () => styles('plan-bar-fill').map((s) => s.transform);

  it('no wipe', async () => {
    await render(themed(<PlanBars rows={rows} wipe={false} />));
    expect(timing).not.toHaveBeenCalled();
    expect(bar()).toEqual([[{ scaleX: 1 }]]);
  });

  it('turned on during the wipe: full at once', async () => {
    hold();
    const view = await render(themed(<PlanBars rows={rows} wipe />));
    expect(bar()).toEqual([[{ scaleX: 0 }]]);
    await view.rerender(themed(<PlanBars rows={rows} wipe={false} />));
    expect(bar()).toEqual([[{ scaleX: 1 }]]);
  });
});

describe('RevealChecklist', () => {
  it.each([
    [false, 8],
    [true, 0],
  ])('reduced: %s, a line rises %i', async (reduceMotion, rise) => {
    hold();
    await render(themed(<RevealChecklist reduceMotion={reduceMotion} onDone={jest.fn()} />));
    await act(async () => void jest.advanceTimersByTime(300));
    const line = screen.getByTestId('reveal-check-emergency', { includeHiddenElements: true });
    expect(line).toHaveStyle({ opacity: 0, transform: [{ translateY: rise }] });
    // The same fade and timeline either way (§8.2).
    expect(timing.mock.calls.map(([, c]) => c.duration)).toEqual([durations.medium]);
  });
});

/** The two rows of story cards: the same rules (§6.4). */
const CARDS = ['one', 'two'].map((code) => ({
  code,
  heading: { text: code, a11y: code },
  body: <Text>{code}</Text>,
})) as unknown as Story[];
describe.each([
  [
    'P-Intro',
    /^intro-card-/,
    async () => void (await renderRouter('./src/app', { initialUrl: '/intro' })),
  ],
  [
    'StoryCards',
    /^story-card-/,
    async () =>
      void (await renderRouter({
        index: () =>
          themed(<StoryCards testID="story" cards={CARDS} footer={null} onView={jest.fn()} />),
      })),
  ],
])('%s', (_, id, open) => {
  const x = () => (styles(id)[0]!.transform as { translateX: number }[])[0]!.translateX;
  const next = () => user().press(screen.getByRole('button', { name: 'Next' }));
  /** How long each card took to come in. */
  const entrances = () =>
    timing.mock.calls
      .map(([, c]) => c as { toValue: number; duration: number; useNativeDriver: boolean })
      .filter((c) => c.toValue === 1 && c.useNativeDriver)
      .map((c) => c.duration);

  it('slides normally', async () => {
    phone(false);
    hold();
    await open();
    expect(x()).toBeGreaterThan(0);
    expect(entrances()).toContain(durations.long);
  });

  it('only fades, over short', async () => {
    phone(true);
    hold();
    await open();
    await screen.findByRole('button', { name: 'Next' });
    timing.mockClear();
    await next();
    expect(x()).toBe(0);
    expect(entrances()).toContain(durations.short);
    expect(entrances()).not.toContain(durations.medium);
  });

  it('turned on while a card comes in: it is there at once', async () => {
    const change = phone(false);
    hold();
    await open();
    expect(styles(id)[0]!.opacity).toBe(0);
    await change(true);
    expect(styles(id)[0]!.opacity).toBe(1);
    expect(x()).toBe(0);
  });

  it.each([true, false])('set to %s with a card at rest: it doesn’t come in again', async (on) => {
    const change = phone(!on);
    await open();
    await act(async () => void jest.advanceTimersByTime(1_000));
    timing.mockClear();
    hold();
    await change(on);
    expect(entrances()).toEqual([]);
    expect(styles(id)[0]!.opacity).toBe(1);
  });
});

describe('a goal’s card', () => {
  const goal = {
    id: 'g',
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: 100,
    savedPaise: 50,
    status: 'active',
    milestonesReached: [],
  } as never;
  it.each([true, false])('reduced: %s, pressed', async (reduced) => {
    phone(reduced);
    await render(
      themed(
        <GoalProgress
          goal={goal}
          savedOf={{ text: 'x', a11y: 'x' }}
          onPress={jest.fn()}
          testID="g"
        />,
      ),
    );
    timing.mockClear();
    await fireEvent(screen.getByTestId('g'), 'pressIn');
    expect(timing.mock.calls.filter(([, c]) => c.toValue === 0.97)).toHaveLength(reduced ? 0 : 1);
  });
});

describe('SwipeRow', () => {
  it('its spring follows the setting, live', async () => {
    const change = phone(true);
    const action = { label: 'x', onPress: jest.fn() };
    const sent = () =>
      (mockSwipeable.mock.lastCall as [{ animationOptions?: { reduceMotion: ReduceMotion } }])[0]
        .animationOptions?.reduceMotion;
    await render(
      themed(
        <SwipeRow edit={action} remove={action} testID="r">
          <Text>row</Text>
        </SwipeRow>,
      ),
    );
    expect(sent()).toBe(ReduceMotion.Always);
    await change(false);
    expect(sent()).toBe(ReduceMotion.Never);
  });
});

it.each([true, false])('Home’s level card with a chip, reduced: %s, pressed', async (reduced) => {
  phone(reduced);
  const card = {
    identity: 'grinder',
    obstacleKey: null,
    provisional: true,
    a11yLabel: 'You are The Grinder.',
  } as unknown as BridgeCard;
  await render(themed(<LevelCard card={card} paused onOpen={jest.fn()} />));
  timing.mockClear();
  await fireEvent(screen.getByTestId('home-bridge-open'), 'pressIn');
  expect(timing.mock.calls.filter(([, c]) => c.toValue === 0.97)).toHaveLength(reduced ? 0 : 1);
});

it('every file that runs an animation of its own is tested for Reduce Motion', () => {
  // `useMotionValue`, `useStepMotion` and the kit's components follow the setting themselves.
  const own =
    /Animated\.(timing|spring|decay|loop|stagger|sequence|parallel)\(|LayoutAnimation|with(Timing|Spring|Repeat)\(|ReanimatedSwipeable'|animated: true/;
  const files = readdirSync(`${__dirname}/..`, { recursive: true }).filter(
    (f) => /\.tsx?$/.test(f) && !f.includes('.test.') && !f.includes('testing/'),
  );
  const found = files.filter((f) => own.test(readFileSync(`${__dirname}/../${f}`, 'utf8')));
  expect(found.sort()).toEqual([
    'features/insights/ui/StoryCards.tsx',
    'features/intro/IntroScreen.tsx',
    'features/reveal/RevealScreen.tsx', // a fade only, which stays (§6.1)
    'features/reveal/ui/Ladder.tsx',
    'features/reveal/ui/PlanBars.tsx',
    'features/reveal/ui/RevealChecklist.tsx',
    'features/spends/ui/SwipeRow.tsx',
  ]);
});

it('every file that animates through the kit’s hooks is tested for Reduce Motion', () => {
  const files = readdirSync(`${__dirname}/..`, { recursive: true }).filter(
    (f) => /\.tsx?$/.test(f) && !f.includes('.test.') && !f.includes('testing/'),
  );
  const hooks = /\b(?:useMotionValue|useStepMotion|usePressScale)\(/;
  expect(
    files.filter((f) => hooks.test(readFileSync(`${__dirname}/../${f}`, 'utf8'))).sort(),
  ).toEqual([
    'features/bridge/LevelUpScreen.tsx', // bridge/level-up.test.tsx
    'features/goals/ui/GoalProgress.tsx',
    'features/home/ui/LevelCard.tsx',
    'features/quiz/QuizScreen.tsx', // motion.test.tsx
    'features/rewards/ui/Medallion.tsx', // motion.test.tsx
  ]);
});

it('screens come and go as the phone does it (§5): the app sets no transition of its own', () => {
  const files = readdirSync(`${__dirname}/../app`, { recursive: true }).filter((f) =>
    /_layout\.tsx$/.test(f),
  );
  const set = files.flatMap((f) => [
    ...readFileSync(`${__dirname}/../app/${f}`, 'utf8').matchAll(/\banimation\w*: *('[^']*'|\S+)/g),
  ]);
  expect([...new Set(set.map((m) => m[1]))]).toEqual(["'none'"]);
});
