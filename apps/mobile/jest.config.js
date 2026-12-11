const path = require('node:path');

// pnpm can install expo-modules-core twice (same version, different peer sets). jest-expo mocks the
// copy it resolves, while Expo modules load the one `expo` resolves, so pin both to `expo`'s copy.
const expoModulesCore = path.dirname(
  require.resolve('expo-modules-core/package.json', {
    paths: [path.dirname(require.resolve('expo/package.json'))],
  }),
);

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['<rootDir>/src/**/*.test.ts?(x)', '<rootDir>/modules/**/*.test.ts'],
  moduleNameMapper: {
    '^expo-modules-core$': expoModulesCore,
    '^expo-modules-core/(.*)$': `${expoModulesCore}/$1`,
  },
};
