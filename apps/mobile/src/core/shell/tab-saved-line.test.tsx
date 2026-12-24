import { ThemeProvider } from '@paisaroll/ui';
import { render, screen } from '@testing-library/react-native';

import { useOnline } from '@/core/network/useOnline';

import { TabSavedLine } from './OfflineBanner';

jest.mock('@/core/network/useOnline', () => ({ useOnline: jest.fn() }));

// WCAG 4.1.3: said once. With no connection the tab's banner says these words.
it.each([
  [false, undefined],
  [true, 'polite'],
])('online %s: live region %s', async (online, live) => {
  jest.mocked(useOnline).mockReturnValue(online);
  await render(
    <ThemeProvider>
      <TabSavedLine text="Showing what was saved." />
    </ThemeProvider>,
  );
  expect(screen.getByText('Showing what was saved.').props.accessibilityLiveRegion).toBe(live);
});
