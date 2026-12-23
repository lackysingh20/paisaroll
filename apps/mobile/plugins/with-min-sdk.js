/**
 * Android 8 (API 26) is the oldest version the app installs on (architecture.md §8; SH §18.3).
 * React Native's own default is 24. Expo's Gradle plugin reads this property for the app and every
 * module (expo-autolinking-settings-plugin), so no extra package is needed.
 */
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'android.minSdkVersion';

function setMinSdk(properties) {
  return [
    ...properties.filter((item) => item.key !== KEY),
    { type: 'property', key: KEY, value: '26' },
  ];
}

module.exports = function withMinSdk(config) {
  return withGradleProperties(config, (mod) => {
    mod.modResults = setMinSdk(mod.modResults);
    return mod;
  });
};
module.exports.setMinSdk = setMinSdk;
