/** The accessibility pass (gate G3; docs/design/accessibility.md): what the shared kit promises. */
import { colors } from '@paisaroll/design-tokens';
import { paise } from '@paisaroll/engine';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { createRef } from 'react';
import { AccessibilityInfo, Dimensions, Platform, StyleSheet } from 'react-native';

import {
  ActionChip,
  AmountInput,
  BottomSheet,
  Button,
  Card,
  Checkbox,
  ChipGroup,
  EmiAmountInput,
  EntryRow,
  IconButton,
  Loaded,
  LoadingLabel,
  ScreenInFront,
  ThemeProvider,
  QuizAmountInput,
  SegmentedControl,
  SkeletonBlock,
  Slider,
  StatusText,
  Text,
  TextField,
  ToastHost,
  VoiceInputBar,
  resetToastForTests,
  showToast,
  type FieldRef,
} from '../src';
import { mockReduceMotion, renderThemed } from './utils';

let announce: jest.SpyInstance;
const os = Platform.OS;
const window = Dimensions.get('window');

/** 1 is the default text size; 2 is the largest on Android (accessibility.md §7). */
const setFontScale = (fontScale: number) =>
  Dimensions.set({ window: { ...window, fontScale }, screen: { ...window, fontScale } });

beforeEach(() => {
  mockReduceMotion(true);
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => undefined)
    // React Native's own test mock keeps its calls between tests.
    .mockClear();
});
afterEach(() => {
  Platform.OS = os;
  setFontScale(window.fontScale);
  jest.restoreAllMocks();
});

const EMI = {
  label: 'Loan amount',
  prefix: '₹',
  suffix: '%',
  text: '5,00,000',
  onChangeText: jest.fn(),
  keyboardType: 'number-pad' as const,
  boxA11y: 'Loan amount, five lakh rupees',
  steps: 5,
  index: 2,
  onSlide: jest.fn(),
  sliderA11y: 'Loan amount',
  valueText: 'five lakh rupees',
  minLabel: '₹10,000',
  maxLabel: '₹1 crore',
  rangeA11y: 'From ten thousand rupees to one crore rupees',
  testID: 'loan',
};
const quiz = (error: string | null) => (
  <QuizAmountInput
    label="Salary"
    value={{ kind: 'amount', paise: 100 }}
    onChange={jest.fn()}
    scale={[0, 100]}
    strings={{
      notSure: 'Not sure',
      optional: '(optional)',
      amountA11y: (l, w) => `${l}, ${w}`,
      sliderA11y: (l) => l,
    }}
    error={error}
    testID="salary"
  />
);
const amount = (error?: string, compact?: boolean) => (
  <AmountInput
    label="Amount"
    value={null}
    onChange={jest.fn()}
    a11yLabel={(l, w) => `${l}, ${w}`}
    error={error}
    compact={compact}
    testID="amount"
  />
);

describe('marks the field’s label already says are hidden on both platforms (§3.1)', () => {
  // `importantForAccessibility` is Android only; on iOS a Text leaves the order with accessible={false}.
  it.each([
    ['AmountInput', amount(), ['₹']],
    ['QuizAmountInput', quiz(null), ['₹']],
    ['EmiAmountInput', <EmiAmountInput key="e" {...EMI} error={null} />, ['₹', '%']],
  ])('%s', async (_, ui, marks) => {
    await renderThemed(ui);
    for (const mark of marks) {
      expect(screen.getByText(mark)).toHaveProp('accessible', false);
      expect(screen.getByText(mark)).toHaveProp('importantForAccessibility', 'no');
    }
  });

  it('TextField’s prefix is read, as the label doesn’t say it', async () => {
    await renderThemed(<TextField label="Mobile number" prefix="+91" />);
    expect(screen.getByText('+91')).not.toHaveProp('importantForAccessibility', 'no');
  });
});

describe('errors are announced on iOS too, and have an icon (§2.1 1.4.1, §3.3)', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  it('AmountInput', async () => {
    await renderThemed(amount('Enter an amount'));
    expect(announce).toHaveBeenCalledWith('Enter an amount', { queue: true });
    expect(screen.getByTestId('amount-error-icon', { includeHiddenElements: true })).toBeTruthy();
  });

  it('AmountInput, compact: its row shows the error and announces it', async () => {
    await renderThemed(amount('Enter an amount', true));
    expect(announce).not.toHaveBeenCalled();
  });

  it('QuizAmountInput, once the box is left', async () => {
    await renderThemed(quiz('Enter an amount from ₹1,000'));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('salary-box'), 'blur');
    expect(announce).toHaveBeenCalledWith('Enter an amount from one thousand rupees', {
      queue: true,
    });
  });

  it('EmiAmountInput, once the box is left', async () => {
    await renderThemed(<EmiAmountInput {...EMI} error="Enter a smaller amount" />);
    await fireEvent(screen.getByTestId('loan-box'), 'blur');
    expect(announce).toHaveBeenCalledWith('Enter a smaller amount', { queue: true });
  });

  it('EntryRow’s refusal has the error icon beside its words', async () => {
    await renderThemed(
      <EntryRow
        title="Lunch"
        subtitle="Food"
        amount={paise(25000)}
        direction="out"
        accessibilityLabel="Lunch"
        rejected={{ message: 'That month is closed.', fixLabel: 'Fix', deleteLabel: 'Delete' }}
        testID="row"
      />,
    );
    expect(screen.getByTestId('refusal-icon', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('StatusText (§3.3)', () => {
  it('stays quiet while its screen is behind another, and speaks once it is in front', async () => {
    Platform.OS = 'ios';
    const at = (front: boolean) => (
      <ScreenInFront value={() => front}>
        <StatusText text="You’re offline." />
      </ScreenInFront>
    );
    const { rerender } = await renderThemed(at(false));
    expect(announce).not.toHaveBeenCalled();
    await rerender(<ThemeProvider scheme="light">{at(true)}</ThemeProvider>);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('is a live region on Android, and tells VoiceOver on iOS', async () => {
    Platform.OS = 'ios';
    await renderThemed(<StatusText text="You’re offline." testID="status" />);
    expect(screen.getByText('You’re offline.')).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(announce).toHaveBeenCalledWith('You’re offline.', { queue: true });
    expect(screen.queryByTestId('status-icon', { includeHiddenElements: true })).toBeNull();
  });

  it('an error has an icon as well as its colour', async () => {
    await renderThemed(<StatusText tone="error" text="That didn’t save." testID="status" />);
    expect(screen.getByText('That didn’t save.')).toHaveStyle({ color: colors.light.error });
    expect(screen.getByTestId('status-icon', { includeHiddenElements: true })).toBeTruthy();
  });

  it('reads amounts in words when given them', async () => {
    Platform.OS = 'ios';
    await renderThemed(<StatusText text="At least ₹100" spoken="At least one hundred rupees" />);
    expect(screen.getByLabelText('At least one hundred rupees')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('At least one hundred rupees', { queue: true });
  });
});

describe('Loaded says "Loading" once (components.md §32)', () => {
  const loading = (
    <LoadingLabel value="Loading">
      <Loaded skeleton={<SkeletonBlock height={40} />}>
        <Text>Ready</Text>
      </Loaded>
    </LoadingLabel>
  );

  it('as one busy element', async () => {
    await renderThemed(loading);
    expect(screen.getByLabelText('Loading')).toBeBusy();
    expect(screen.getByLabelText('Loading')).toHaveProp('accessible', true);
    expect(screen.getByLabelText('Loading')).toHaveProp('accessibilityLiveRegion', 'polite');
  });

  it('and tells VoiceOver', async () => {
    Platform.OS = 'ios';
    await renderThemed(loading);
    expect(announce.mock.calls).toEqual([['Loading', { queue: true }]]);
  });
});

describe('keyboard focus is visible: a 2 `primary` ring, offset 2 (2.4.7)', () => {
  const YN = [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ] as const;
  const ring = { outlineWidth: 2, outlineOffset: 2, outlineColor: colors.light.primary };
  it.each([
    ['Button', <Button key="1" testID="x" label="Go" />],
    ['IconButton', <IconButton key="2" testID="x" icon="add" label="Go" />],
    ['ActionChip', <ActionChip key="3" testID="x" label="Go" onPress={jest.fn()} />],
    ['Card', <Card key="4" testID="x" accessibilityLabel="Go" onPress={jest.fn()} />],
    ['Checkbox', <Checkbox key="5" testID="x" label="Go" checked={false} onChange={jest.fn()} />],
    [
      'Chip',
      <ChipGroup key="6" testID="c" label="Q" options={YN} value={null} onChange={jest.fn()} />,
      'c-yes',
    ],
    [
      'SegmentedControl',
      <SegmentedControl
        key="7"
        testID="s"
        label="Q"
        options={YN}
        value="no"
        onChange={jest.fn()}
      />,
      's-yes',
    ],
    [
      'Slider',
      <Slider
        key="8"
        testID="x"
        steps={3}
        index={0}
        onChange={jest.fn()}
        accessibilityLabel="Go"
        valueText=""
      />,
    ],
    [
      'EntryRow',
      <EntryRow
        key="9"
        testID="x"
        title="Lunch"
        subtitle="Food"
        amount={paise(100)}
        direction="out"
        accessibilityLabel="Lunch"
        onPress={jest.fn()}
      />,
    ],
    [
      'VoiceInputBar "+"',
      <VoiceInputBar
        key="10"
        label="l"
        placeholder="p"
        addLabel="Add"
        onSubmitText={jest.fn()}
        onAdd={jest.fn()}
      />,
      'add-button',
    ],
  ])('%s', async (_, ui, id = 'x') => {
    await renderThemed(ui);
    const style = () => StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(style().outlineWidth).toBeUndefined();
    await fireEvent(screen.getByTestId(id), 'focus');
    expect(style()).toMatchObject(ring);
    await fireEvent(screen.getByTestId(id), 'blur');
    expect(style().outlineWidth).toBeUndefined();
  });

  // `primary` on `surface.inverse` is 2.72:1 in light, under 3:1 (conflict-log 107, M13).
  it.each(['light', 'dark'] as const)(
    '%s: `accent.onInverse` for a control on a hero card or a toast',
    async (scheme) => {
      await renderThemed(
        <>
          <Card variant="hero">
            <Button testID="on-hero" label="Go" />
          </Card>
          <ToastHost />
        </>,
        scheme,
      );
      const undo = { label: 'Undo', onPress: jest.fn(), onClose: jest.fn() };
      await act(async () => showToast('Deleted', undefined, undo));
      for (const id of ['on-hero', 'toast-action']) {
        await fireEvent(screen.getByTestId(id), 'focus');
        expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({
          ...ring,
          outlineColor: colors[scheme]['accent.onInverse'],
        });
      }
      resetToastForTests();
    },
  );

  it('stays `primary` around a hero card that is a button: its ring is on the screen, not the card', async () => {
    await renderThemed(
      <Card variant="hero" testID="x" accessibilityLabel="Go" onPress={jest.fn()} />,
    );
    await fireEvent(screen.getByTestId('x'), 'focus');
    expect(StyleSheet.flatten(screen.getByTestId('x').props.style)).toMatchObject(ring);
  });

  it('AmountInput’s box, as TextField’s', async () => {
    await renderThemed(amount());
    expect(screen.getByTestId('amount-box')).toHaveStyle({ borderWidth: 1 });
    await fireEvent(screen.getByTestId('amount'), 'focus');
    expect(screen.getByTestId('amount-box')).toHaveStyle({
      borderWidth: 2,
      borderColor: colors.light.primary,
    });
  });
});

it('a form can move focus to the field in error (§3.4)', async () => {
  const text = createRef<FieldRef>();
  const money = createRef<FieldRef>();
  await renderThemed(
    <>
      <TextField ref={text} label="Name" />
      <AmountInput
        ref={money}
        label="Amount"
        value={null}
        onChange={jest.fn()}
        a11yLabel={(l) => l}
      />
    </>,
  );
  expect(text.current?.focus).toEqual(expect.any(Function));
  expect(money.current?.focus).toEqual(expect.any(Function));
});

it('BottomSheet closes with VoiceOver’s escape gesture (2.1.2)', async () => {
  const onClose = jest.fn();
  await renderThemed(
    <BottomSheet visible onClose={onClose} testID="sheet">
      <Text>Inside</Text>
    </BottomSheet>,
  );
  await fireEvent(screen.getByTestId('sheet'), 'accessibilityEscape');
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('destructiveText keeps 4.5:1 on its pressed `tint` (brand-and-tokens.md §3.5 rule 2)', async () => {
  await renderThemed(<Button variant="destructiveText" label="Delete" testOnly_pressed />);
  expect(screen.getByText('Delete')).toHaveStyle({ color: colors.light['error.strong'] });
});

describe('text at 200% (§7)', () => {
  const row = (
    <EntryRow
      title="A very long name for one lunch in the city"
      subtitle="Food"
      amount={paise(12345600)}
      direction="out"
      accessibilityLabel="Lunch"
      testID="row"
    />
  );

  it('EntryRow never cuts its title, and its amount goes under the words', async () => {
    setFontScale(2);
    await renderThemed(row);
    expect(screen.getByText(/A very long name/)).not.toHaveProp('numberOfLines', 1);
    expect(within(screen.getByTestId('amount-under')).getByText('₹1,23,456')).toBeOnTheScreen();
  });

  it('at the default size the amount stays at the end of the row', async () => {
    setFontScale(1);
    await renderThemed(row);
    expect(within(screen.getByTestId('amount-beside')).getByText('₹1,23,456')).toBeOnTheScreen();
  });

  it('SegmentedControl’s labels wrap instead of being cut', async () => {
    const options = [
      { value: 'a', label: 'Reducing balance' },
      { value: 'b', label: 'Flat rate' },
    ];
    await renderThemed(
      <SegmentedControl label="Type" options={options} value="a" onChange={jest.fn()} />,
    );
    expect(screen.getByText('Reducing balance')).not.toHaveProp('numberOfLines', 1);
  });
});
