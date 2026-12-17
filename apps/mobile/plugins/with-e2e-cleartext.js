/**
 * End-to-end builds only (ADR 0900): lets a release build talk plain HTTP to the local Compose
 * stack on the emulator's host (http://10.0.2.2:8080). Does nothing unless E2E_CLEARTEXT=1 is set
 * at prebuild, so store builds keep Android's default of HTTPS only.
 */
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withE2eCleartext(config) {
  if (process.env.E2E_CLEARTEXT !== '1') return config;
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) throw new Error('withE2eCleartext: AndroidManifest has no <application>');
    app.$['android:usesCleartextTraffic'] = 'true';
    return mod;
  });
};
