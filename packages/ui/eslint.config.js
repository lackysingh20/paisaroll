// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const noColorLiterals = require('./eslint-no-color-literals');

module.exports = defineConfig([expoConfig, noColorLiterals, { ignores: ['coverage/*'] }]);
