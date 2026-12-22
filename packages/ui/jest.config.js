/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Reanimated's build for Jest; the app's copy says why it is wrapped.
  resolver: '<rootDir>/../../apps/mobile/jest.resolver.js',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['<rootDir>/test/**/*.test.ts?(x)'],
  // A slow CI runner takes over 5 s for a file's first render (Skeleton, run 50465517103), as
  // in apps/mobile.
  testTimeout: 15_000,
};
