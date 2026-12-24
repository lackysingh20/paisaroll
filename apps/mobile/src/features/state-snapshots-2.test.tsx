/**
 * What every screen shows in each state screens.md lists, in light and dark: half 2 of 2. A change to
 * a state shows up as a diff of its outline in the .snap file: test IDs, controls and words, no
 * styles. If the change is meant, run this file with `-u` and commit it.
 */
import type { ColorScheme } from '@paisaroll/design-tokens';

import { snapshotStates } from './testing/state-snapshots';

let mockScheme: ColorScheme = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

snapshotStates(1, (scheme) => {
  mockScheme = scheme;
});
