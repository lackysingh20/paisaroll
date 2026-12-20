/**
 * The app and @paisaroll/ui must load the same copy of react-native and react-native-safe-area-context:
 * with two copies, a ui component's `useSafeAreaInsets()` finds no provider (the app's provider is the
 * other copy's context). The root `overrides` in pnpm-workspace.yaml keeps pnpm to one peer variant.
 */
// The app's tsconfig has no Node types; Jest runs on Node, so these few are declared here.
declare function require(id: 'node:module'): {
  createRequire(from: string): { resolve(id: string): string };
};
declare function require(id: 'node:path'): { join(...parts: string[]): string };
declare const __dirname: string;
const { createRequire } = require('node:module');
const { join } = require('node:path');

const fromApp = createRequire(join(__dirname, '../../../package.json'));
const fromUi = createRequire(join(__dirname, '../../../../../packages/ui/package.json'));

it.each(['react-native', 'react-native-safe-area-context'])(
  'resolves one copy of %s for the app and @paisaroll/ui',
  (pkg) => {
    expect(fromUi.resolve(`${pkg}/package.json`)).toBe(fromApp.resolve(`${pkg}/package.json`));
  },
);
