/**
 * The app and @paisaroll/ui must load the same copy of react-native and react-native-safe-area-context:
 * with two copies, a ui component's `useSafeAreaInsets()` finds no provider (the app's provider is the
 * other copy's context). The root `overrides` in pnpm-workspace.yaml keeps pnpm to one peer variant.
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const fromApp = createRequire(path.join(__dirname, '../../../package.json'));
const fromUi = createRequire(require.resolve('@paisaroll/ui/package.json'));

it.each(['react-native', 'react-native-safe-area-context'])(
  'resolves one copy of %s for the app and @paisaroll/ui',
  (pkg) => {
    expect(fromUi.resolve(`${pkg}/package.json`)).toBe(fromApp.resolve(`${pkg}/package.json`));
  },
);
