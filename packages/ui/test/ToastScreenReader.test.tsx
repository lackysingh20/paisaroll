import { act, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ACTION_TOAST_MS, resetToastForTests, showToast, TOAST_MS, ToastHost } from '../src';
import { renderThemed } from './utils';

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const undo = () => ({ label: 'Undo', onPress: jest.fn(), onClose: jest.fn() });
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** Controls the screen reader and lets a test turn it on or off live. */
function mockScreenReader(initial: boolean) {
  let listener: ((value: boolean) => void) | undefined;
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(initial);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
    event: string,
    handler: (value: boolean) => void,
  ) => {
    if (event === 'screenReaderChanged') listener = handler;
    return { remove: jest.fn() };
  }) as never);
  return { change: (value: boolean) => act(async () => listener?.(value)) };
}

// Conflict-log 102.
describe('Toast with an action and a screen reader', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetToastForTests();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('on: stays until the action is used', async () => {
    mockScreenReader(true);
    const action = undo();
    await renderThemed(<ToastHost closeLabel="Close" />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await wait(ACTION_TOAST_MS * 100);
    expect(action.onClose).not.toHaveBeenCalled();
    await user().press(screen.getByRole('button', { name: 'Undo' }));
    expect(action.onPress).toHaveBeenCalledTimes(1);
    expect(action.onClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('on: Close dismisses it without the action, and the next toast shows', async () => {
    mockScreenReader(true);
    const action = undo();
    await renderThemed(<ToastHost closeLabel="Close" />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await act(async () => showToast('Synced'));
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveStyle({ minWidth: 48, minHeight: 48 });
    await user().press(close);
    expect(action.onClose).toHaveBeenCalledTimes(1);
    expect(action.onPress).not.toHaveBeenCalled();
    expect(screen.getByText('Synced')).toBeOnTheScreen();
  });

  it('on: a toast without an action has no Close and still hides after TOAST_MS', async () => {
    mockScreenReader(true);
    await renderThemed(<ToastHost closeLabel="Close" />);
    await act(async () => showToast('Saved'));
    expect(screen.queryByRole('button')).toBeNull();
    await wait(TOAST_MS);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('off: closes after 5 seconds, with no Close button', async () => {
    mockScreenReader(false);
    const action = undo();
    await renderThemed(<ToastHost closeLabel="Close" />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    await wait(ACTION_TOAST_MS - 1);
    expect(action.onClose).not.toHaveBeenCalled();
    await wait(1);
    expect(action.onClose).toHaveBeenCalledTimes(1);
  });

  it('turned on while the toast is open: it stays', async () => {
    const reader = mockScreenReader(false);
    const action = undo();
    await renderThemed(<ToastHost closeLabel="Close" />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await wait(ACTION_TOAST_MS - 1);
    await reader.change(true);
    await wait(ACTION_TOAST_MS * 100);
    expect(action.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();
  });

  it('turned off while the toast is open: it closes 5 seconds later', async () => {
    const reader = mockScreenReader(true);
    const action = undo();
    await renderThemed(<ToastHost closeLabel="Close" />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await wait(ACTION_TOAST_MS * 2);
    await reader.change(false);
    await wait(ACTION_TOAST_MS - 1);
    expect(action.onClose).not.toHaveBeenCalled();
    await wait(1);
    expect(action.onClose).toHaveBeenCalledTimes(1);
  });
});
