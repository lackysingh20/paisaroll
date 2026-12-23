/** Focus goes back to what opened a sheet when it closes (accessibility.md §3.4; WCAG 2.4.3). */
import { paise } from '@paisaroll/engine';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState, type ReactElement } from 'react';
import { AccessibilityInfo, Text as RNText } from 'react-native';

import {
  ActionChip,
  BottomSheet,
  Button,
  Card,
  Checkbox,
  CurrentRoute,
  EntryRow,
  IconButton,
  Pressable,
  ProvisionalChip,
  VoiceInputBar,
  useReturnFocus,
} from '../src';
import { renderThemed } from './utils';

// The test renderer has no native tags: pass the instance through, to see which view gets focus.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (ref: unknown) => ref,
}));

let focus: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  focus = jest
    .spyOn(AccessibilityInfo, 'setAccessibilityFocus')
    .mockClear()
    .mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** The test IDs focus was sent to. */
const focused = () =>
  focus.mock.calls.map(([n]) => (n as { props: { testID?: string } }).props.testID);
/** Twice: the sheet leaves, then focus moves. */
const settle = async () => {
  for (let i = 0; i < 2; i++) await act(async () => void jest.advanceTimersByTime(1_000));
};
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
  await settle();
};

type Open = { onPress: () => void; testID: string };
function Page({ opener, inside }: { opener: (p: Open) => ReactElement; inside?: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {opener({ onPress: () => setOpen(true), testID: 'opener' })}
      <BottomSheet visible={open} onClose={() => setOpen(false)} testID="sheet">
        <Button label="Close" onPress={() => setOpen(false)} testID="close" />
        {inside}
      </BottomSheet>
    </>
  );
}

const button = (p: Open) => <Button label="Open" {...p} />;

describe('a sheet gives focus back to the control that opened it', () => {
  it.each<[string, (p: Open) => ReactElement]>([
    ['Button', button],
    ['IconButton', (p) => <IconButton icon="add" label="Open" {...p} />],
    ['Card', (p) => <Card accessibilityLabel="Open" {...p} />],
    ['Pressable', (p) => <Pressable accessibilityRole="button" accessibilityLabel="Open" {...p} />],
    ['ActionChip', (p) => <ActionChip label="Open" {...p} />],
    ['ProvisionalChip', (p) => <ProvisionalChip label="Open" {...p} />],
    [
      'EntryRow',
      (p) => (
        <EntryRow
          title="Lunch"
          subtitle="Food"
          amount={paise(100)}
          direction="out"
          accessibilityLabel="Lunch"
          {...p}
        />
      ),
    ],
    [
      'Checkbox',
      ({ onPress, testID }) => (
        <Checkbox label="Open" checked={false} onChange={onPress} testID={testID} />
      ),
    ],
  ])('%s', async (_, opener) => {
    await renderThemed(<Page opener={opener} />);
    await press('opener');
    expect(focused()).toEqual([]);
    await press('close');
    expect(focused()).toEqual(['opener']);
  });

  it('opened by the add bar’s “+”: back to it', async () => {
    await renderThemed(
      <Page
        opener={({ onPress }) => (
          <VoiceInputBar
            label="Type"
            placeholder="Type"
            addLabel="Add"
            onSubmitText={() => undefined}
            onAdd={onPress}
          />
        )}
      />,
    );
    await press('add-button');
    await press('close');
    expect(focused()).toEqual(['add-button']);
  });

  it('opened by a screen reader’s action on a row: back to the row', async () => {
    await renderThemed(
      <Page
        opener={({ onPress, testID }) => (
          <EntryRow
            title="Lunch"
            subtitle="Food"
            amount={paise(100)}
            direction="out"
            accessibilityLabel="Lunch"
            onPress={() => undefined}
            actions={[{ name: 'edit', label: 'Edit', onPress }]}
            testID={testID}
          />
        )}
      />,
    );
    await fireEvent(screen.getByTestId('opener'), 'accessibilityAction', {
      nativeEvent: { actionName: 'edit' },
    });
    await settle();
    await press('close');
    expect(focused()).toEqual(['opener']);
  });

  it('closed from the scrim, then by Back: the same', async () => {
    await renderThemed(<Page opener={button} />);
    await press('opener');
    await fireEvent.press(screen.getByTestId('sheet-scrim', { includeHiddenElements: true }));
    await settle();
    expect(focused()).toEqual(['opener']);
    await press('opener');
    await fireEvent(screen.getByTestId('sheet-modal'), 'requestClose');
    await settle();
    expect(focused()).toEqual(['opener', 'opener']);
  });

  it('a sheet its screen takes away with itself, the same', async () => {
    function Mounted() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button label="Open" onPress={() => setOpen(true)} testID="opener" />
          {open ? (
            <BottomSheet visible onClose={() => setOpen(false)} testID="sheet">
              <Button label="Close" onPress={() => setOpen(false)} testID="close" />
            </BottomSheet>
          ) : null}
        </>
      );
    }
    await renderThemed(<Mounted />);
    await press('opener');
    await press('close');
    expect(focused()).toEqual(['opener']);
  });

  it('a second sheet, opened from the first: back to the screen’s control, once', async () => {
    function Two() {
      const [open, setOpen] = useState<1 | 2 | null>(null);
      return (
        <>
          <Button label="Open" onPress={() => setOpen(1)} testID="opener" />
          <BottomSheet visible={open === 1} onClose={() => setOpen(null)} testID="one">
            <Button label="Next" onPress={() => setOpen(2)} testID="next" />
          </BottomSheet>
          <BottomSheet visible={open === 2} onClose={() => setOpen(null)} testID="two">
            <Button label="Close" onPress={() => setOpen(null)} testID="close" />
          </BottomSheet>
        </>
      );
    }
    await renderThemed(<Two />);
    await press('opener');
    await press('next');
    expect(screen.getByTestId('two')).toBeOnTheScreen();
    expect(focused()).toEqual([]);
    await press('close');
    expect(focused()).toEqual(['opener']);
  });
});

describe('focus is left alone', () => {
  it('when the control has gone', async () => {
    function Gone() {
      const [open, setOpen] = useState(false);
      const [there, setThere] = useState(true);
      return (
        <>
          {there ? (
            <Button label="Delete" onPress={() => setOpen(true)} testID="opener" />
          ) : (
            <RNText>Deleted</RNText>
          )}
          <BottomSheet visible={open} onClose={() => setOpen(false)}>
            <Button
              label="Yes"
              onPress={() => {
                setThere(false);
                setOpen(false);
              }}
              testID="yes"
            />
          </BottomSheet>
        </>
      );
    }
    await renderThemed(<Gone />);
    await press('opener');
    await press('yes');
    expect(focused()).toEqual([]);
  });

  it('when the sheet led to another screen', async () => {
    let route = '/goals';
    const read = () => route;
    await renderThemed(
      <CurrentRoute value={read}>
        <Page opener={button} />
      </CurrentRoute>,
    );
    await press('opener');
    route = '/goals/new';
    await press('close');
    expect(focused()).toEqual([]);
  });
});

it('useReturnFocus: a modal screen gives it back too, and its own controls keep theirs', async () => {
  let route = '/';
  const read = () => route;
  function App() {
    const [modal, setModal] = useState(false);
    useReturnFocus(modal, 'screen');
    return (
      <>
        <Button
          label="Add"
          onPress={() => {
            route = '/entry/new';
            setModal(true);
          }}
          testID="add"
        />
        {modal ? (
          <>
            <Page opener={button} />
            <Button
              label="Save"
              onPress={() => {
                route = '/';
                setModal(false);
              }}
              testID="save"
            />
          </>
        ) : null}
      </>
    );
  }
  await renderThemed(
    <CurrentRoute value={read}>
      <App />
    </CurrentRoute>,
  );
  await press('add');
  await press('opener');
  await press('close');
  expect(focused()).toEqual(['opener']);
  await press('save');
  expect(focused()).toEqual(['opener', 'add']);
});
