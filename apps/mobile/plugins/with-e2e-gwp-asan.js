/**
 * Turns off Android's sampled memory checker, GWP-ASan, in every Android build. It trips on a
 * free inside Hermes about once in 100 launches on the Android 14 emulator and kills the app at
 * launch (Hermes issue #2225, React Native 0.88.1). First added for end-to-end builds only (T2);
 * the owner extended it to store builds (conflict-log row 106). Store builds lose that checker's
 * memory-bug reports. Revisit at the next React Native upgrade, or once Hermes fixes #2225.
 */
const { withAndroidManifest } = require('expo/config-plugins');

/** `android:gwpAsanMode="never"` on `<application>`. */
function neverSample(manifest) {
  const app = manifest.manifest.application?.[0];
  if (!app) throw new Error('withE2eGwpAsan: AndroidManifest has no <application>');
  app.$['android:gwpAsanMode'] = 'never';
  return manifest;
}

function withE2eGwpAsan(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults = neverSample(mod.modResults);
    return mod;
  });
}

module.exports = withE2eGwpAsan;
module.exports.neverSample = neverSample;
