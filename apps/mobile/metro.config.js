// Expo's default Metro config, with Storybook (ADR 0310). Storybook is in the bundle only when
// EXPO_PUBLIC_STORYBOOK_ENABLED=true (`pnpm storybook`); otherwise `withStorybook` replaces every
// Storybook import and the .rnstorybook folder with empty modules, so release builds carry none.
// Sentry's web replay and feedback are browser code no phone runs, about 150 KB: left out (owner,
// conflict-log 107 M26). `e2e/sweeps/bundle-modules.mjs` fails the build if they come back.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withSentryFeedbackResolver, withSentryResolver } = require('@sentry/react-native/metro');
const { withStorybook } = require('@storybook/react-native/metro/withStorybook');

const config = withStorybook(getDefaultConfig(__dirname), {
  enabled: process.env.EXPO_PUBLIC_STORYBOOK_ENABLED === 'true',
  configPath: path.resolve(__dirname, '.rnstorybook'),
  liteMode: true,
});

module.exports = withSentryFeedbackResolver(withSentryResolver(config, false), false);
