/**
 * End-to-end builds only (T2, batch 8 nightlies): turns off Android's sampled memory checker,
 * GWP-ASan, which trips on a free inside Hermes about once in 100 launches on the Android 14
 * emulator and kills the app at launch (Hermes issue #2225, React Native 0.88.1). Does nothing
 * unless E2E_CLEARTEXT=1 is set at prebuild, the flag that marks the nightly's build, so store
 * builds keep Android's default. Whether store builds should do the same is owner question 21.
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
  if (process.env.E2E_CLEARTEXT !== '1') return config;
  return withAndroidManifest(config, (mod) => {
    mod.modResults = neverSample(mod.modResults);
    return mod;
  });
}

module.exports = withE2eGwpAsan;
module.exports.neverSample = neverSample;
