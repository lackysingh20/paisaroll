// Expo's default Metro config, with Storybook (ADR 0310). Storybook is in the bundle only when
// EXPO_PUBLIC_STORYBOOK_ENABLED=true (`pnpm storybook`); otherwise `withStorybook` replaces every
// Storybook import and the .rnstorybook folder with empty modules, so release builds carry none.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withStorybook } = require('@storybook/react-native/metro/withStorybook');

module.exports = withStorybook(getDefaultConfig(__dirname), {
  enabled: process.env.EXPO_PUBLIC_STORYBOOK_ENABLED === 'true',
  configPath: path.resolve(__dirname, '.rnstorybook'),
  liteMode: true,
});
