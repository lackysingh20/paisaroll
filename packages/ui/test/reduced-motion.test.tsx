/**
 * Reduce Motion turned on while a component is part-way (motion-haptics.md §8.3): it is at once where it
 * would be had the setting been on from the start. One row per component that animates; what each shows
 * under the setting is in motion.test.tsx and the component's own tests.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, type ViewStyle } from 'react-native';

import {
  AnimatedRows,
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  Crossfade,
  IconButton,
  ListeningRing,
  Loaded,
  ProgressFill,
  resetToastForTests,
  SegmentedControl,
  showToast,
  SkeletonBlock,
  Slider,
  StepProgress,
  Text,
  TextField,
  ThemeProvider,
  ToastHost,
} from '../src';
import { renderThemed } from './utils';

// packages/ui has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
};
declare const __dirname: string;
const { readFileSync, readdirSync } = require('node:fs');

const noop = () => undefined;
const themed = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;

/** Every hook that reads the setting listens for itself, so all of them are told. */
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

/** Where everything is and how solid it looks. */
function drawn() {
  const out: unknown[] = [];
  const walk = (n: NonNullable<typeof screen.root>) => {
    const { transform, opacity, height } = (StyleSheet.flatten(n.props.style as ViewStyle) ??
      {}) as ViewStyle;
    out.push([n.type, transform ?? null, opacity ?? 1, height ?? null]);
    for (const c of n.children) if (typeof c !== 'string') walk(c);
  };
  if (screen.root) walk(screen.root);
  return out;
}

const chips = (value: 'a' | 'b') => (
  <ChipGroup
    label="Pick"
    value={value}
    onChange={noop}
    options={[
      { value: 'a', label: 'One' },
      { value: 'b', label: 'Two' },
    ]}
  />
);
const segments = (value: 'a' | 'b') => (
  <SegmentedControl
    role="tab"
    label="View"
    value={value}
    onChange={noop}
    options={[
      { value: 'a', label: 'One' },
      { value: 'b', label: 'Two' },
    ]}
    testID="seg"
  />
);
const rows = (...ids: string[]) => (
  <AnimatedRows gap={8}>
    {ids.map((id) => (
      <Text key={id}>{id}</Text>
    ))}
  </AnimatedRows>
);
const pressed = (id: string) => () => fireEvent(screen.getByTestId(id), 'pressIn');
const show = (ui: ReactElement) => () => screen.rerender(themed(ui));
const LAYOUT = { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 8 } } };

/** What is on the screen, and what sets it moving. */
const move = (ui: ReactElement, go: () => unknown) => [ui, go] as const;
const MOVES: Record<string, ReturnType<typeof move>> = {
  AnimatedRows: move(rows('a'), show(rows('a', 'b'))),
  BottomSheet: move(
    <BottomSheet visible={false} onClose={noop}>
      <Text>In a sheet</Text>
    </BottomSheet>,
    show(
      <BottomSheet visible onClose={noop}>
        <Text>In a sheet</Text>
      </BottomSheet>,
    ),
  ),
  Button: move(<Button label="Save" onPress={noop} testID="b" />, pressed('b')),
  Card: move(
    <Card accessibilityLabel="Open" onPress={noop} testID="c">
      <Text>Words</Text>
    </Card>,
    pressed('c'),
  ),
  Chip: move(chips('a'), show(chips('b'))),
  Crossfade: move(
    <Crossfade value={1}>
      <Text>1</Text>
    </Crossfade>,
    show(
      <Crossfade value={2}>
        <Text>2</Text>
      </Crossfade>,
    ),
  ),
  FieldError: move(
    <TextField label="Name" />,
    show(<TextField label="Name" error="Enter your name" />),
  ),
  IconButton: move(
    <IconButton icon="close" label="Close" onPress={noop} testID="i" />,
    pressed('i'),
  ),
  ListeningRing: move(
    <ListeningRing listening={false}>
      <Text>mic</Text>
    </ListeningRing>,
    show(
      <ListeningRing listening>
        <Text>mic</Text>
      </ListeningRing>,
    ),
  ),
  Loaded: move(
    <Loaded skeleton={<View />}>
      <Text>Words</Text>
    </Loaded>,
    show(
      <Loaded skeleton={null}>
        <Text>Words</Text>
      </Loaded>,
    ),
  ),
  ProgressFill: move(<ProgressFill percent={40} />, async () => {
    await fireEvent(screen.getByTestId('progress-fill-area'), 'layout', LAYOUT);
    await screen.rerender(themed(<ProgressFill percent={60} />));
  }),
  SegmentedControl: move(segments('a'), show(segments('b'))),
  Skeleton: move(<View />, show(<SkeletonBlock height={40} />)),
  Slider: move(
    <Slider steps={11} index={0} onChange={noop} accessibilityLabel="S" valueText="" />,
    show(<Slider steps={11} index={5} onChange={noop} accessibilityLabel="S" valueText="" />),
  ),
  StepProgress: move(
    <StepProgress step={1} total={3} />,
    show(<StepProgress step={2} total={3} />),
  ),
  Toast: move(<ToastHost />, () => act(async () => showToast('Saved'))),
};

let timing: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  resetToastForTests();
  timing = jest.spyOn(Animated, 'timing');
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('turned on part-way', () => {
  it.each(Object.entries(MOVES))('%s goes straight to its end', async (_, [ui, go]) => {
    phone(true);
    await renderThemed(ui);
    await go();
    await act(async () => void jest.advanceTimersByTime(1_000));
    const settled = drawn();
    await screen.unmount();
    resetToastForTests();

    // Now it starts to move, and gets nowhere.
    const change = phone(false);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() }));
    await renderThemed(ui);
    await go();
    expect(timing).toHaveBeenCalled();
    await change(true);
    await act(async () => void jest.advanceTimersByTime(1_000));
    expect(drawn()).toEqual(settled);
  });
});

it('every file of the kit that animates is tested for Reduce Motion', () => {
  const animates =
    /\b(?:useMotionValue|useStepMotion|usePressScale)\(|Animated\.(?:timing|spring|decay|loop|sequence|parallel|stagger)\(|LayoutAnimation|with(?:Timing|Spring|Repeat)\(|<LottieView|\btransition=/;
  const files = readdirSync(`${__dirname}/../src`)
    .filter((f) => animates.test(readFileSync(`${__dirname}/../src/${f}`, 'utf8')))
    .map((f) => f.replace(/\.tsx?$/, ''));
  expect(files.sort()).toEqual(
    [
      ...Object.keys(MOVES),
      'ArtImage', // ArtImage.test.tsx: its fade, over 200 ms, is off
      'Lottie', // Lottie.test.tsx: still, and goes still part-way
      'MoneyRings', // MoneyRings.test.tsx: a fade, and it settles part-way
      // The hooks behind the others.
      'useMotionValue', // motion.test.tsx
      'usePressScale', // Button, Card and IconButton above
      'useStepMotion', // motion.test.tsx
    ].sort(),
  );
});
