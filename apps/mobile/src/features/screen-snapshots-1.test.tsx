/**
 * What every screen of screens.md shows, in light and dark, at 100% and the largest text (day five,
 * lane A): half 1 of 2. A change to a screen shows up as a diff of its outline in the .snap file: test
 * IDs, controls and words, no styles. If the change is meant, run this file with `-u` and commit it.
 */
import type { ColorScheme } from '@paisaroll/design-tokens';

import { snapshotScreens } from './testing/screen-snapshots';

jest.mock('@/core/api/platform-fetch', () => ({ platformFetch: jest.fn() }));
jest.mock('@/core/outbox/OutboxProvider', () =>
  jest
    .requireActual<typeof import('./spends/testing/memory-outbox')>(
      './spends/testing/memory-outbox',
    )
    .mockOutboxProvider(),
);
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 5 },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
}));
let mockScheme: ColorScheme = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

snapshotScreens(0, (scheme) => {
  mockScheme = scheme;
});
