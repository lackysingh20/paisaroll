/** T2: GWP-ASan off in every Android build, store builds included (CL 106, see the plugin). */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { afterEach, describe, it } from 'node:test';

const withE2eGwpAsan = createRequire(import.meta.url)('./with-e2e-gwp-asan.js');

const manifest = () => ({
  manifest: { application: [{ $: { 'android:name': '.MainApplication' } }] },
});

describe('withE2eGwpAsan', () => {
  const env = process.env.E2E_CLEARTEXT;
  afterEach(() => {
    if (env === undefined) delete process.env.E2E_CLEARTEXT;
    else process.env.E2E_CLEARTEXT = env;
  });

  it('in a store build (no E2E_CLEARTEXT), also registers an Android manifest change (CL 106)', () => {
    delete process.env.E2E_CLEARTEXT;
    const out = withE2eGwpAsan({ name: 'PaisaRoll', slug: 'paisaroll' });
    assert.equal(typeof out.mods?.android?.manifest, 'function');
  });

  it('in an end-to-end build, registers an Android manifest change', () => {
    process.env.E2E_CLEARTEXT = '1';
    const out = withE2eGwpAsan({ name: 'PaisaRoll', slug: 'paisaroll' });
    assert.equal(typeof out.mods?.android?.manifest, 'function');
  });

  it('sets android:gwpAsanMode="never" on <application>, keeping its other attributes', () => {
    const m = withE2eGwpAsan.neverSample(manifest());
    assert.deepEqual(m.manifest.application[0].$, {
      'android:name': '.MainApplication',
      'android:gwpAsanMode': 'never',
    });
  });
});
