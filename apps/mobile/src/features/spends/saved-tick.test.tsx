/** The success tick in the toast for a saved entry (conflict-log 97; components.md §33 "icon"). */
import { ThemeProvider, ToastHost } from '@paisaroll/ui';
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import tick from '../../../assets/art/lottie/success-tick.json';
import { announceSaved } from './EntryScreen';
import { resetToastForTests } from './ui/Toast';

const t = ((key: string) => key) as unknown as Parameters<typeof announceSaved>[0];
const toastTick = () => screen.queryByTestId('toast-tick', { includeHiddenElements: true });

async function save(offline: boolean) {
  await render(
    <ThemeProvider scheme="light">
      <ToastHost />
    </ThemeProvider>,
  );
  await act(async () => announceSaved(t, 25_000, offline));
}

describe('the saved toast', () => {
  beforeEach(resetToastForTests);

  it('has the success tick, 24 wide and hidden from screen readers', async () => {
    await save(false);
    expect(toastTick()).toBeOnTheScreen();
    expect(toastTick()).toHaveProp('sourceJson', JSON.stringify(tick));
    expect(StyleSheet.flatten(toastTick()?.props.style)).toMatchObject({ width: 24 });
    expect(toastTick()).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    expect(screen.getByTestId('toast')).toHaveAccessibleName('form.saved');
  });

  it('has no tick while the entry waits to sync', async () => {
    await save(true);
    expect(screen.getByText('form.savedOffline')).toBeOnTheScreen();
    expect(toastTick()).toBeNull();
  });
});
