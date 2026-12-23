/** Android 8 (API 26) is the oldest version we support (architecture.md §8; SH §18.3). */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const withMinSdk = require('./with-min-sdk.js');

const KEY = 'android.minSdkVersion';

describe('withMinSdk', () => {
  it('is in app.json, so every Android build gets it', () => {
    assert.ok(require('../app.json').expo.plugins.includes('./plugins/with-min-sdk'));
  });

  it('registers a gradle.properties change', () => {
    const out = withMinSdk({ name: 'PaisaRoll', slug: 'paisaroll' });
    assert.equal(typeof out.mods?.android?.gradleProperties, 'function');
  });

  it('sets the minimum once, keeping the other properties', () => {
    const other = { type: 'property', key: 'hermesEnabled', value: 'true' };
    const expected = [other, { type: 'property', key: KEY, value: '26' }];
    assert.deepEqual(withMinSdk.setMinSdk([other]), expected);
    assert.deepEqual(
      withMinSdk.setMinSdk([other, { type: 'property', key: KEY, value: '24' }]),
      expected,
    );
  });
});
