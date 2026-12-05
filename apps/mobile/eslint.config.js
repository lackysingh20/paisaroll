// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
// Same rule as packages/ui: colours come from @paisaroll/design-tokens only.
const noColorLiterals = require('@paisaroll/ui/eslint-no-color-literals');

module.exports = defineConfig([
  expoConfig,
  noColorLiterals,
  { ignores: ['android/*', 'ios/*', '.expo/*', 'coverage/*', 'expo-env.d.ts'] },
]);
