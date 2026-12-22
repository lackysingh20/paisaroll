const path = require('node:path');

// pnpm can install expo-modules-core twice (same version, different peer sets). jest-expo mocks the
// copy it resolves, while Expo modules load the one `expo` resolves, so pin both to `expo`'s copy.
const expoModulesCore = path.dirname(
  require.resolve('expo-modules-core/package.json', {
    paths: [path.dirname(require.resolve('expo/package.json'))],
  }),
);

// Compile with the React Compiler, as the app does (app.json `experiments.reactCompiler`): jest-expo's
// caller doesn't ask for it, so tests otherwise run code the phone never runs.
const { transform } = require('jest-expo/jest-preset');
const babel = Object.keys(transform).find((k) => k === '\\.[jt]sx?$');
const [babelJest, babelOptions] = transform[babel];

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  transform: {
    ...transform,
    [babel]: [
      babelJest,
      { ...babelOptions, caller: { ...babelOptions.caller, supportsReactCompiler: true } },
    ],
  },
  resolver: '<rootDir>/jest.resolver.js',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // On CI's cold cache a file's first render took longer than Jest's 5 s default (P-Home's first
  // test). Same value as sign-in.test.tsx. jest.setup.ts now loads the routes before the first test.
  testTimeout: 15_000,
  testMatch: ['<rootDir>/src/**/*.test.ts?(x)', '<rootDir>/modules/**/*.test.ts'],
  moduleNameMapper: {
    '^expo-modules-core$': expoModulesCore,
    '^expo-modules-core/(.*)$': `${expoModulesCore}/$1`,
  },
};
