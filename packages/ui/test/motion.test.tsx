/** motion-haptics.md §5: each row's tokens, and its Reduce Motion column. */
import { durations, easings } from '@paisaroll/design-tokens';
import { act, fireEvent, screen, userEvent, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactElement } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import {
  AnimatedRows,
  BottomSheet,
  Card,
  ChipGroup,
  Crossfade,
  IconButton,
  ListeningRing,
  Loaded,
  ProgressFill,
  resetToastForTests,
  SegmentedControl,
  setHapticsEnabled,
  showToast,
  SkeletonBlock,
  StepProgress,
  Text,
  TextField,
  ThemeProvider,
  TOAST_MS,
  ToastHost,
  useMotionValue,
  useSheetExit,
  useStepMotion,
} from '../src';
import { mockReduceMotion, renderThemed } from './utils';

type Curve = keyof typeof easings;
let timing: jest.SpyInstance;

/** What was animated since the last call: target, milliseconds and curve. */
function runs() {
  const out = timing.mock.calls.map(([, c]) => {
    const curve = (Object.keys(easings) as Curve[]).find((k) => {
      const [x1, y1, x2, y2] = easings[k];
      return Easing.bezier(x1, y1, x2, y2)(0.3) === c.easing(0.3);
    });
    return [c.toValue, c.duration, curve];
  });
  timing.mockClear();
  return out;
}
const themed = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;
const styleOf = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

beforeEach(() => {
  timing = jest.spyOn(Animated, 'timing');
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  setHapticsEnabled(true);
});

describe('useMotionValue', () => {
  /** Never finishes, so a test can change things mid-run. */
  function hold() {
    const stop = jest.fn();
    timing.mockImplementation(() => ({ start: jest.fn(), stop }));
    return stop;
  }
  let value: Animated.Value;
  function Probe({ to, onEnd }: { to: number; onEnd?: () => void }) {
    // eslint-disable-next-line react-hooks/globals
    value = useMotionValue(to, { duration: 'short', easing: 'standard', onEnd });
    return null;
  }
  const now = () => (value as unknown as { __getValue(): number }).__getValue();

  it('does not animate on mount', async () => {
    mockReduceMotion(false);
    await renderThemed(<Probe to={1} />);
    expect(runs()).toEqual([]);
  });

  it('jumps to the end when Reduce Motion is turned on mid-run (§8.3)', async () => {
    const setting = mockReduceMotion(false);
    const stop = hold();
    const onEnd = jest.fn();
    const view = await renderThemed(<Probe to={0} onEnd={onEnd} />);
    await view.rerender(themed(<Probe to={1} onEnd={onEnd} />));
    expect(runs()).toHaveLength(1);
    expect(now()).toBe(0);
    await act(async () => setting.change(true));
    expect(stop).toHaveBeenCalled();
    expect(now()).toBe(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('stops when it unmounts', async () => {
    mockReduceMotion(false);
    const stop = hold();
    const view = await renderThemed(<Probe to={0} />);
    await view.rerender(themed(<Probe to={1} />));
    await view.unmount();
    expect(stop).toHaveBeenCalled();
  });
});

describe('press: IconButton and pressable Card', () => {
  const cases = [
    ['IconButton', <IconButton key="i" icon="add" label="Go" />],
    [
      'Card',
      <Card key="c" onPress={jest.fn()} accessibilityLabel="Go">
        <Text>Body</Text>
      </Card>,
    ],
  ] as const;

  it.each(cases)('%s scales to 0.97 over micro, standard, and back', async (_, ui) => {
    mockReduceMotion(false);
    await renderThemed(ui);
    const button = () => screen.getByRole('button', { name: 'Go' });
    await fireEvent(button(), 'pressIn');
    expect(runs()).toEqual([[0.97, durations.micro, 'standard']]);
    expect(button()).toHaveStyle({ transform: [{ scale: 0.97 }] });
    await fireEvent(button(), 'pressOut');
    expect(runs()).toEqual([[1, durations.micro, 'standard']]);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it.each(cases)('%s keeps to its fill under Reduce Motion', async (_, ui) => {
    mockReduceMotion(true);
    await renderThemed(ui);
    await fireEvent(screen.getByRole('button', { name: 'Go' }), 'pressIn');
    expect(runs()).toEqual([]);
    expect(
      StyleSheet.flatten(screen.getByRole('button', { name: 'Go' }).props.style).transform,
    ).toBeUndefined();
  });

  it('Card presses, darkens while pressed, and a plain Card is not a button', async () => {
    mockReduceMotion(true);
    const onPress = jest.fn();
    await renderThemed(
      <>
        <Card onPress={onPress} accessibilityLabel="Open" />
        <Card testID="plain" />
      </>,
    );
    const rest = StyleSheet.flatten(screen.getByRole('button').props.style).backgroundColor;
    await fireEvent(screen.getByRole('button'), 'pressIn');
    expect(StyleSheet.flatten(screen.getByRole('button').props.style).backgroundColor).not.toBe(
      rest,
    );
    await fireEvent(screen.getByRole('button'), 'pressOut');
    await userEvent.setup().press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

const YN = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;
type Yn = 'yes' | 'no';

function Chips() {
  const [value, setValue] = useState<Yn | null>(null);
  return <ChipGroup<Yn> label="Q" options={YN} value={value} onChange={setValue} />;
}

describe('Chip select', () => {
  it('crossfades the fill over micro', async () => {
    mockReduceMotion(false);
    await renderThemed(<Chips />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Yes' }));
    expect(runs()).toEqual([[1, durations.micro, 'standard']]);
  });
  it('is instant under Reduce Motion, with the haptic', async () => {
    mockReduceMotion(true);
    await renderThemed(<Chips />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Yes' }));
    expect(runs()).toEqual([]);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });
});

function Segments({ role }: { role?: 'tab' | 'radio' }) {
  const [value, setValue] = useState<Yn>('yes');
  return (
    <SegmentedControl<Yn>
      label="View"
      options={YN}
      value={value}
      onChange={setValue}
      role={role}
      testID="seg"
    />
  );
}
const track = { nativeEvent: { layout: { x: 0, y: 0, width: 212, height: 48 } } };

describe('SegmentedControl', () => {
  it('slides the pill over short, standard, with one selection haptic per change', async () => {
    mockReduceMotion(false);
    await renderThemed(<Segments />);
    await fireEvent(screen.getByLabelText('View'), 'layout', track);
    // 212 wide, padding 4, gap 4: two segments of 100.
    expect(styleOf('seg-pill')).toMatchObject({ width: 100, transform: [{ translateX: 0 }] });
    await fireEvent.press(screen.getByRole('radio', { name: 'No' }));
    expect(runs()).toContainEqual([1, durations.short, 'standard']);
    expect(styleOf('seg-pill')).toMatchObject({ transform: [{ translateX: 104 }] });
    await fireEvent.press(screen.getByRole('radio', { name: 'No' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('crossfades over short under Reduce Motion, with no pill', async () => {
    mockReduceMotion(true);
    await renderThemed(<Segments />);
    await fireEvent(screen.getByLabelText('View'), 'layout', track);
    expect(screen.queryByTestId('seg-pill', { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'No' }));
    expect(runs()).toEqual([
      [0, durations.short, 'standard'],
      [1, durations.short, 'standard'],
    ]);
  });

  it('tab role: a tab list with the selected state; segments are 40 high in a 48 target', async () => {
    mockReduceMotion(false);
    await renderThemed(<Segments role="tab" />);
    expect(screen.getByLabelText('View')).toHaveProp('accessibilityRole', 'tablist');
    expect(screen.getByRole('tab', { name: 'Yes' })).toBeSelected();
    expect(screen.getByTestId('seg-no')).toHaveStyle({ minHeight: 40 });
    expect(screen.getByTestId('seg-no')).toHaveProp('hitSlop', 4);
  });
});

describe('BottomSheet', () => {
  const sheet = (visible: boolean, words: string, onClosed?: () => void, id = 'sheet') => (
    <BottomSheet visible={visible} onClose={jest.fn()} onClosed={onClosed} testID={id}>
      <Text>{words}</Text>
    </BottomSheet>
  );

  it('enters over medium decelerating, leaves over short accelerating', async () => {
    mockReduceMotion(false);
    const onClosed = jest.fn();
    const view = await renderThemed(sheet(true, 'In', onClosed));
    expect(runs()).toEqual([[1, durations.medium, 'emphasizedDecelerate']]);
    expect(styleOf('sheet')).toMatchObject({ transform: [{ translateY: 0 }] });
    expect(onClosed).not.toHaveBeenCalled();
    await view.rerender(themed(sheet(false, 'In', onClosed)));
    expect(runs()).toEqual([[0, durations.short, 'emphasizedAccelerate']]);
    expect(screen.queryByText('In')).toBeNull();
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  // On iOS a view keeps what a replaced animated node last wrote to it, so a sheet whose nodes change
  // as it opens can stay below the screen or invisible, over its scrim (iOS run 51034253077).
  it('moves by the same nodes from the start of its entrance to the end', async () => {
    mockReduceMotion(false);
    let driving: unknown[] = [];
    let value: { __getChildren(): unknown[] } | undefined;
    timing.mockImplementation((v) => ({
      start: () => {
        value = v;
        driving = [...v.__getChildren()];
      },
      stop: jest.fn(),
    }));
    await renderThemed(sheet(true, 'In'));
    const before = styleOf('sheet').transform;
    await fireEvent(screen.getByTestId('sheet', { includeHiddenElements: true }), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } },
    });
    expect(styleOf('sheet').transform).toEqual(before);
    expect(driving).toHaveLength(2); // the scrim's and the sheet's
    expect(value?.__getChildren()).toEqual(driving);
  });

  it('starts with nothing animated on the sheet until the setting is known', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    const attach = jest.spyOn(Animated.Value.prototype as never, '__addChild' as never);
    await renderThemed(sheet(true, 'In'));
    expect(styleOf('sheet').opacity).toBe(0);
    expect(attach).toHaveBeenCalledTimes(1); // the scrim's
  });

  it('fades in place over short under Reduce Motion', async () => {
    mockReduceMotion(true);
    const view = await renderThemed(sheet(true, 'In'));
    expect(runs()).toEqual([[1, durations.short, 'standard']]);
    expect(styleOf('sheet').transform).toBeUndefined();
    expect(styleOf('sheet').opacity).toBe(1);
    await view.rerender(themed(sheet(false, 'In')));
    expect(runs()).toEqual([[0, durations.short, 'standard']]);
  });

  it('while leaving: keeps its last content, ignores taps, and the next sheet waits', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(
      <>
        {sheet(false, 'Two', undefined, 'b')}
        {sheet(true, 'One', undefined, 'a')}
      </>,
    );
    let finish: ((r: { finished: boolean }) => void) | undefined;
    timing.mockImplementation(() => ({
      start: (cb: typeof finish) => {
        finish = cb;
      },
      stop: jest.fn(),
    }));
    await view.rerender(
      themed(
        <>
          {sheet(true, 'Two', undefined, 'b')}
          {sheet(false, 'Changed', undefined, 'a')}
        </>,
      ),
    );
    expect(screen.getByText('One')).toBeOnTheScreen();
    expect(screen.queryByText('Changed')).toBeNull();
    expect(screen.getByTestId('a-frame')).toHaveProp('pointerEvents', 'none');
    expect(screen.queryByText('Two')).toBeNull();
    await act(async () => finish?.({ finished: true }));
    expect(screen.queryByText('One')).toBeNull();
    expect(screen.getByText('Two')).toBeOnTheScreen();
  });

  // Turning `pointerEvents` to none makes a view a stacking context, and React Native then moves its
  // children into it. A screen closing under the sheet makes Android refuse the move, and the app
  // dies: "The specified child already has a parent" (T4, Android run 51198351802).
  it('keeps its frame a stacking context, so leaving never moves the scrim to a new parent', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(sheet(true, 'In'));
    expect(screen.getByTestId('sheet-frame')).toHaveProp('collapsable', false);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(sheet(false, 'In')));
    expect(screen.getByTestId('sheet-frame')).toHaveProp('pointerEvents', 'none');
    expect(screen.getByTestId('sheet-frame')).toHaveProp('collapsable', false);
  });
});

describe('BottomSheet edge cases', () => {
  it('asked to open and close before it came up: never shows, and can open later', async () => {
    mockReduceMotion(false);
    const onClosed = jest.fn();
    // Opens in its first render, and is closed again by an effect of the same commit.
    function Quick({ later }: { later: boolean }) {
      const [open, setOpen] = useState(true);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      useEffect(() => setOpen(false), []);
      return (
        <BottomSheet visible={open || later} onClose={jest.fn()} onClosed={onClosed} testID="q">
          <Text>Quick</Text>
        </BottomSheet>
      );
    }
    const view = await renderThemed(<Quick later={false} />);
    expect(screen.queryByText('Quick')).toBeNull();
    expect(onClosed).not.toHaveBeenCalled();
    await view.rerender(themed(<Quick later />));
    expect(screen.getByText('Quick')).toBeOnTheScreen();
  });

  it('useSheetExit runs the way out once, after the sheet has gone', async () => {
    mockReduceMotion(false);
    const out: string[] = [];
    function Route() {
      const exit = useSheetExit();
      return (
        <BottomSheet
          visible={exit.visible}
          onClosed={exit.onClosed}
          onClose={() => exit.leave(() => out.push('back'))}
          testID="route"
        >
          <Text onPress={() => exit.leave(() => out.push('next'))}>Next</Text>
        </BottomSheet>
      );
    }
    await renderThemed(<Route />);
    await fireEvent.press(screen.getByText('Next'));
    expect(screen.queryByText('Next')).toBeNull();
    expect(out).toEqual(['next']);
  });
});

describe('Toast', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetToastForTests();
  });
  afterEach(() => jest.useRealTimers());

  it('rises 8dp and fades in over short, then fades out over short', async () => {
    mockReduceMotion(false);
    // Held at the start, to see where it comes from.
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Saved'));
    expect(runs()).toEqual([
      [1, durations.short, 'emphasizedDecelerate'],
      [1, durations.short, 'emphasizedDecelerate'],
    ]);
    expect(styleOf('toast-host')).toMatchObject({ opacity: 0, transform: [{ translateY: 8 }] });
    await act(async () => jest.advanceTimersByTime(TOAST_MS));
    expect(runs()).toEqual([[0, durations.short, 'emphasizedAccelerate']]);
  });

  it('only fades under Reduce Motion', async () => {
    mockReduceMotion(true);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Saved'));
    expect(runs()).toEqual([[1, durations.short, 'emphasizedDecelerate']]);
    expect(styleOf('toast-host')).toMatchObject({ opacity: 0, transform: [{ translateY: 0 }] });
  });
});

describe('AnimatedRows', () => {
  const rows = (...ids: string[]) => (
    <AnimatedRows gap={8}>
      {ids.map((id) => (
        <Text key={id}>{id}</Text>
      ))}
    </AnimatedRows>
  );
  const shown = () => screen.getAllByText(/^[a-z]$/).map((n) => n.props.children);

  it('the first rows just appear; a new one expands over short', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(rows('b', 'c'));
    expect(runs()).toEqual([]);
    await view.rerender(themed(rows('a', 'b', 'c')));
    expect(runs()).toEqual([[1, durations.short, 'emphasizedDecelerate']]);
    expect(shown()).toEqual(['a', 'b', 'c']);
  });

  it('a removed row holds its place while it collapses, untappable, then goes', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(rows('a', 'b', 'c'));
    let finish: ((r: { finished: boolean }) => void) | undefined;
    timing.mockImplementation(() => ({
      start: (cb: typeof finish) => {
        finish = cb;
      },
      stop: jest.fn(),
    }));
    await view.rerender(themed(rows('a', 'c')));
    expect(runs()).toEqual([[0, durations.short, 'emphasizedAccelerate']]);
    const all = screen.getAllByText(/^[a-z]$/, { includeHiddenElements: true });
    expect(all.map((n) => n.props.children)).toEqual(['a', 'b', 'c']);
    // Hidden from screen readers at once.
    expect(shown()).toEqual(['a', 'c']);
    await act(async () => finish?.({ finished: true }));
    expect(screen.queryByText('b', { includeHiddenElements: true })).toBeNull();
  });

  it('is instant both ways under Reduce Motion', async () => {
    mockReduceMotion(true);
    const view = await renderThemed(rows('a'));
    await view.rerender(themed(rows('a', 'b')));
    await view.rerender(themed(rows('b')));
    expect(runs()).toEqual([]);
    expect(shown()).toEqual(['b']);
  });
});

describe('Crossfade (number changes)', () => {
  const amount = (n: number) => (
    <Crossfade value={n}>
      <Text>{`${n} coins`}</Text>
    </Crossfade>
  );

  it('fades the old value out as the new one fades in, over short: no values between', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(amount(20));
    expect(runs()).toEqual([]);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(amount(40)));
    expect(runs()).toEqual([[1, durations.short, 'standard']]);
    const texts = screen.getAllByText(/coins/, { includeHiddenElements: true });
    expect(texts.map((n) => n.props.children).sort()).toEqual(['20 coins', '40 coins']);
    // Screen readers only ever have the new one.
    expect(screen.getAllByText(/coins/)).toHaveLength(1);
  });

  it('drops the old value at the end, and is instant under Reduce Motion', async () => {
    mockReduceMotion(true);
    const view = await renderThemed(amount(20));
    await view.rerender(themed(amount(40)));
    expect(runs()).toEqual([]);
    expect(screen.queryByText('20 coins', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('40 coins')).toBeOnTheScreen();
  });
});

describe('Loaded (skeleton to content)', () => {
  const page = (loading: boolean) => (
    <Loaded skeleton={loading ? <SkeletonBlock height={160} /> : null}>
      <Text>Rent</Text>
    </Loaded>
  );
  const hidden = { includeHiddenElements: true };

  it('shows only the skeleton while loading', async () => {
    mockReduceMotion(false);
    await renderThemed(page(true));
    expect(screen.getByTestId('skeleton-block')).toBeOnTheScreen();
    expect(screen.queryByText('Rent', hidden)).toBeNull();
  });

  it('content already there just appears', async () => {
    mockReduceMotion(false);
    await renderThemed(page(false));
    expect(runs()).toEqual([]);
    expect(screen.getByText('Rent')).toBeOnTheScreen();
  });

  it('crossfades over short: the skeleton leaves on top, out of the layout and unread', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(page(true));
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    runs();
    await view.rerender(themed(page(false)));
    expect(runs()).toEqual([[1, durations.short, 'standard']]);
    expect(styleOf('loaded-content').opacity).toBe(0);
    expect(styleOf('loaded-skeleton')).toMatchObject({ position: 'absolute', opacity: 1 });
    expect(screen.queryByTestId('skeleton-block')).toBeNull();
    expect(screen.getByTestId('skeleton-block', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Rent')).toBeOnTheScreen();
  });

  it('drops the skeleton at the end, and fades again after another load', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(page(true));
    for (const turn of [1, 2]) {
      runs();
      await view.rerender(themed(page(false)));
      expect(runs()).toEqual([[turn, durations.short, 'standard']]);
      expect(screen.queryByTestId('skeleton-block', hidden)).toBeNull();
      expect(styleOf('loaded-content').opacity).toBe(1);
      await view.rerender(themed(page(true)));
      expect(screen.getByTestId('skeleton-block')).toBeOnTheScreen();
      expect(screen.queryByText('Rent', hidden)).toBeNull();
    }
  });

  it('is instant under Reduce Motion', async () => {
    mockReduceMotion(true);
    const view = await renderThemed(page(true));
    await view.rerender(themed(page(false)));
    expect(runs()).toEqual([]);
    expect(screen.queryByTestId('skeleton-block', hidden)).toBeNull();
    expect(styleOf('loaded-content').opacity).toBe(1);
  });
});

describe('ProgressFill (goal bar)', () => {
  const bar = (percent: number) => (
    <View>
      <ProgressFill percent={percent} />
    </View>
  );
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 8 } } };

  it('grows from the old value to the new over medium, standard', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(bar(40));
    await fireEvent(screen.getByTestId('progress-fill-area'), 'layout', layout);
    expect(runs()).toEqual([]);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(bar(60)));
    expect(runs()).toEqual([[60, durations.medium, 'standard']]);
    // Starts where the old bar ended: 20% of 200 to the left of its final place.
    const { width, transform } = styleOf('progress-fill');
    expect(width).toBe('60%');
    expect((transform as { translateX: number }[])[0]!.translateX).toBeCloseTo(-40);
  });

  it('is instant under Reduce Motion', async () => {
    mockReduceMotion(true);
    const view = await renderThemed(bar(40));
    await view.rerender(themed(bar(60)));
    expect(runs()).toEqual([]);
    expect(styleOf('progress-fill')).toMatchObject({
      width: '60%',
      transform: [{ translateX: 0 }],
    });
  });
});

describe('StepProgress', () => {
  it('fills the new segment over short', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(<StepProgress step={1} total={3} />);
    expect(runs()).toEqual([]);
    await view.rerender(themed(<StepProgress step={2} total={3} />));
    expect(runs()).toEqual([[1, durations.short, 'standard']]);
  });
  it('fills from the previous step when it mounts with one (the quiz remounts it)', async () => {
    mockReduceMotion(false);
    await renderThemed(<StepProgress step={2} from={1} total={3} />);
    expect(runs()).toEqual([[1, durations.short, 'standard']]);
  });
  it('is instant under Reduce Motion', async () => {
    mockReduceMotion(true);
    await renderThemed(<StepProgress step={2} from={1} total={3} />);
    expect(runs()).toEqual([]);
  });
});

describe('Field error', () => {
  const field = (error?: string) => <TextField label="Name" error={error} />;

  it('fades the text in over short and the border over micro, with no shake', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(field());
    await view.rerender(themed(field('Enter your name')));
    expect(runs().sort()).toEqual([
      [0, durations.micro, 'standard'],
      [1, durations.short, 'emphasizedDecelerate'],
    ]);
    // A new message in place of the old one doesn't fade again.
    await view.rerender(themed(field('Use 2 to 50 letters')));
    expect(runs()).toEqual([]);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('is instant under Reduce Motion', async () => {
    mockReduceMotion(true);
    await renderThemed(field('Enter your name'));
    expect(runs()).toEqual([]);
    expect(screen.getByText('Enter your name')).toBeOnTheScreen();
  });
});

describe('ListeningRing', () => {
  const ring = (listening: boolean) => (
    <ListeningRing listening={listening}>
      <Text>mic</Text>
    </ListeningRing>
  );

  it('pulses xlong each way while listening, and stops with it', async () => {
    mockReduceMotion(false);
    const loop = jest.spyOn(Animated, 'loop');
    const view = await renderThemed(ring(false));
    expect(loop).not.toHaveBeenCalled();
    expect(screen.queryByTestId('listening-ring', { includeHiddenElements: true })).toBeNull();
    await view.rerender(themed(ring(true)));
    expect(loop).toHaveBeenCalledTimes(1);
    expect(runs()).toEqual([
      [1, durations.xlong, 'standard'],
      [0, durations.xlong, 'standard'],
    ]);
    const stop = jest.spyOn(loop.mock.results[0]!.value as Animated.CompositeAnimation, 'stop');
    await view.rerender(themed(ring(false)));
    expect(stop).toHaveBeenCalled();
  });

  it('is a still ring under Reduce Motion', async () => {
    mockReduceMotion(true);
    const loop = jest.spyOn(Animated, 'loop');
    await renderThemed(ring(true));
    expect(loop).not.toHaveBeenCalled();
    expect(screen.getByTestId('listening-ring', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('useStepMotion (quiz steps)', () => {
  function Step({ step }: { step: number | null }) {
    const { style, previous } = useStepMotion(step);
    return (
      <Animated.View key={step} testID="step" style={style}>
        <Text>{`from ${previous}`}</Text>
      </Animated.View>
    );
  }
  const x = () => (styleOf('step').transform as { translateX: number }[])[0]!.translateX;

  it('shifts 16dp in the direction of travel over medium', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(<Step step={null} />);
    await view.rerender(themed(<Step step={2} />));
    expect(runs()).toEqual([]);
    expect(styleOf('step').opacity).toBe(1);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(<Step step={3} />));
    expect(runs()).toEqual([[1, durations.medium, 'emphasizedDecelerate']]);
    expect(x()).toBe(16);
    expect(styleOf('step').opacity).toBe(0);
    expect(within(screen.getByTestId('step')).getByText('from 2')).toBeOnTheScreen();
  });

  it('comes from the other side going back', async () => {
    mockReduceMotion(false);
    const view = await renderThemed(<Step step={3} />);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(<Step step={2} />));
    expect(x()).toBe(-16);
  });

  it('only fades, over short, under Reduce Motion', async () => {
    mockReduceMotion(true);
    const view = await renderThemed(<Step step={2} />);
    timing.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn() }));
    await view.rerender(themed(<Step step={3} />));
    expect(runs()).toEqual([[1, durations.short, 'standard']]);
    expect(x()).toBe(0);
  });
});
