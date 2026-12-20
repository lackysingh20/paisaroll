/// <reference types="@storybook/react-native/metro-env" />

// The app has React Native's `NodeRequire`, not Node's `NodeJS.Require`, which Storybook's
// metro-env extends: give it Metro's `require.context` for the generated storybook.requires.ts.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- declaration merging
interface NodeRequire extends __MetroModuleApi.RequireFunction {}
