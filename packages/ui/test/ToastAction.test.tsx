import { colors } from '@paisaroll/design-tokens';
import { act, screen, userEvent } from '@testing-library/react-native';

import {
  ACTION_TOAST_MS,
  closeActionToast,
  resetToastForTests,
  showToast,
  TOAST_MS,
  ToastHost,
} from '../src';
import { renderThemed } from './utils';

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const undo = () => ({ label: 'Undo', onPress: jest.fn(), onClose: jest.fn() });
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

// components.md §11 and §33; interaction-pass.md SP1.
describe('Toast with an action', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetToastForTests();
  });
  afterEach(() => jest.useRealTimers());

  it('stays 5 seconds, then closes once without its action', async () => {
    const action = undo();
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    expect(ACTION_TOAST_MS).toBe(5_000);
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveStyle({ minHeight: 48 });
    expect(screen.getByText('Undo')).toHaveStyle({ color: colors.light['accent.onInverse'] });
    await wait(ACTION_TOAST_MS - 1);
    expect(action.onClose).not.toHaveBeenCalled();
    await wait(1);
    expect(action.onClose).toHaveBeenCalledTimes(1);
    expect(action.onPress).not.toHaveBeenCalled();
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('the action runs once, hides the toast and never closes it as well', async () => {
    const action = undo();
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await user().press(screen.getByTestId('toast-action'));
    expect(action.onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('toast')).toBeNull();
    await wait(ACTION_TOAST_MS * 2);
    expect(action.onClose).not.toHaveBeenCalled();
  });

  it('a second action toast closes the first', async () => {
    const [first, second] = [undo(), undo()];
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Deleted ₹250', undefined, first));
    await act(async () => showToast('Deleted ₹80', undefined, second));
    expect(first.onClose).toHaveBeenCalledTimes(1);
    expect(second.onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Deleted ₹80')).toBeOnTheScreen();
  });

  it('a plain toast waits its turn, so it never cuts the action short', async () => {
    const action = undo();
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await act(async () => showToast('Synced'));
    expect(screen.getByTestId('toast-action')).toBeOnTheScreen();
    expect(screen.queryByText('Synced')).toBeNull();
    await wait(ACTION_TOAST_MS);
    expect(screen.getByText('Synced')).toBeOnTheScreen();
    await wait(TOAST_MS);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('closeActionToast closes it now; with none open it does nothing', async () => {
    const action = undo();
    await renderThemed(<ToastHost />);
    await act(async () => showToast('Deleted ₹250', undefined, action));
    await act(async () => closeActionToast());
    expect(action.onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('toast')).toBeNull();
    await act(async () => showToast('Saved'));
    await act(async () => closeActionToast());
    expect(screen.getByText('Saved')).toBeOnTheScreen();
  });
});
