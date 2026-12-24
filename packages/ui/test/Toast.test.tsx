import { colors } from '@paisaroll/design-tokens';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { ACTION_TOAST_MS, resetToastForTests, showToast, TOAST_MS, ToastHost } from '../src';
import { renderThemed } from './utils';

describe('Toast', () => {
  const original = Platform.OS;
  beforeEach(() => {
    jest.useFakeTimers();
    resetToastForTests();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    Platform.OS = original;
  });

  it('shows the text, is read with the spoken label, and hides after TOAST_MS', async () => {
    await renderThemed(<ToastHost />);
    expect(screen.queryByTestId('toast')).toBeNull();
    await act(async () => showToast('Saved ₹250', 'Saved two hundred fifty rupees'));
    expect(screen.getByText('Saved ₹250')).toBeOnTheScreen();
    const toast = screen.getByTestId('toast');
    expect(toast).toHaveProp('accessibilityLabel', 'Saved two hundred fifty rupees');
    expect(toast).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(toast).toHaveStyle({ backgroundColor: colors.light['surface.inverse'] });
    await act(async () => jest.advanceTimersByTime(TOAST_MS - 1));
    expect(screen.getByTestId('toast')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(1));
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('shows one at a time: a new toast replaces the last and gets its own full time', async () => {
    await renderThemed(<ToastHost />);
    await act(async () => showToast('First'));
    await act(async () => jest.advanceTimersByTime(TOAST_MS - 100));
    await act(async () => showToast('Second'));
    expect(screen.queryByText('First')).toBeNull();
    await act(async () => jest.advanceTimersByTime(TOAST_MS - 1));
    expect(screen.getByText('Second')).toBeOnTheScreen();
    // Spoken label defaults to the text.
    expect(screen.getByTestId('toast')).toHaveProp('accessibilityLabel', 'Second');
  });

  it('shows a toast fired before the host mounted (Save, then back)', async () => {
    showToast('Saved');
    await renderThemed(<ToastHost />);
    expect(screen.getByText('Saved')).toBeOnTheScreen();
  });

  it('shows an icon beside the text when given one, and none otherwise', async () => {
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Saved', 'Saved', <View testID="tick" />));
    expect(screen.getByTestId('toast')).toContainElement(screen.getByTestId('tick'));
    expect(screen.getByTestId('toast')).toHaveTextContent('Saved');
    await act(async () => showToast('Deleted'));
    expect(screen.queryByTestId('tick')).toBeNull();
  });

  it('announces on iOS, where there are no live regions', async () => {
    Platform.OS = 'ios';
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    showToast('Saved ₹250', 'Saved two hundred fifty rupees');
    expect(announce).toHaveBeenCalledWith('Saved two hundred fifty rupees');
  });

  it('sits the given distance above the bottom, with dark colours in dark', async () => {
    await renderThemed(<ToastHost bottomOffset={120} />, 'dark');
    await act(async () => showToast('Saved'));
    expect(screen.getByTestId('toast-host')).toHaveStyle({ bottom: 120 });
    expect(screen.getByText('Saved')).toHaveStyle({ color: colors.dark['text.onInverse'] });
  });
});

// Conflict-log 107, M16 (WCAG 2.2.1).
describe('a toast waits while it is touched', () => {
  const undo = () => ({ label: 'Undo', onPress: jest.fn(), onClose: jest.fn() });
  beforeEach(() => {
    jest.useFakeTimers();
    resetToastForTests();
  });
  afterEach(() => jest.useRealTimers());

  it.each([
    ['a plain one', undefined, TOAST_MS],
    ['one with an action', undo(), ACTION_TOAST_MS],
  ])('%s, then has its full time again', async (_, action, ms) => {
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Saved', undefined, action as never));
    await act(async () => jest.advanceTimersByTime(ms - 500));
    await fireEvent(screen.getByTestId('toast'), 'touchStart');
    await act(async () => jest.advanceTimersByTime(ms * 10));
    expect(screen.getByTestId('toast')).toBeOnTheScreen();
    expect(screen.getByTestId('toast-host')).not.toHaveProp('pointerEvents', 'none');

    await fireEvent(screen.getByTestId('toast'), 'touchEnd');
    await act(async () => jest.advanceTimersByTime(ms - 500));
    expect(screen.getByTestId('toast')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(1_000));
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('a finger that slides away lets it go, and the next toast is not held', async () => {
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Saved'));
    await fireEvent(screen.getByTestId('toast'), 'touchStart');
    await fireEvent(screen.getByTestId('toast'), 'touchCancel');
    await act(async () => jest.advanceTimersByTime(TOAST_MS + 500));
    expect(screen.queryByTestId('toast')).toBeNull();

    await act(async () => showToast('Saved'));
    await fireEvent(screen.getByTestId('toast'), 'touchStart');
    await act(async () => showToast('Synced'));
    await act(async () => jest.advanceTimersByTime(TOAST_MS + 500));
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});
