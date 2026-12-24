/** Store builds drop plain HTTP to local addresses (conflict-log 107, M8; MASVS-NETWORK-1). */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { afterEach, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const withStoreAts = require('./with-store-ats.js');

const CONFIG = { name: 'PaisaRoll', slug: 'paisaroll' };
const plist = () => ({
  CFBundleName: 'PaisaRoll',
  NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
});
const before = process.env.EXPO_PUBLIC_APP_ENV;

describe('withStoreAts', () => {
  afterEach(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = before;
  });

  it('is in app.json, so every iOS build gets it', () => {
    assert.ok(require('../app.json').expo.plugins.includes('./plugins/with-store-ats'));
  });

  it('changes the Info.plist of a prod build only: Metro and the nightly need local HTTP', () => {
    for (const env of [undefined, 'local', 'staging']) {
      if (env === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
      else process.env.EXPO_PUBLIC_APP_ENV = env;
      assert.equal(withStoreAts({ ...CONFIG }).mods, undefined, String(env));
    }
    process.env.EXPO_PUBLIC_APP_ENV = 'prod';
    assert.equal(typeof withStoreAts({ ...CONFIG }).mods?.ios?.infoPlist, 'function');
  });

  it('removes local networking and keeps everything else', () => {
    assert.deepEqual(withStoreAts.dropLocalNetworking(plist()), {
      CFBundleName: 'PaisaRoll',
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false },
    });
    assert.deepEqual(withStoreAts.dropLocalNetworking({ CFBundleName: 'x' }), {
      CFBundleName: 'x',
    });
  });
});
