/** Store builds trust only the two CAs that can issue our certificate (ADR 0314; MASVS-NETWORK-2). */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const withCertPinning = require('./with-cert-pinning.js');
const { PINS, androidConfig, pinAndroidManifest, pinInfoPlist, writeAndroidConfig } =
  withCertPinning;

const CONFIG = { name: 'PaisaRoll', slug: 'paisaroll' };
const before = process.env.EXPO_PUBLIC_APP_ENV;

describe('withCertPinning', () => {
  afterEach(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = before;
  });

  it('is in app.json, so every store build gets it', () => {
    assert.ok(require('../app.json').expo.plugins.includes('./plugins/with-cert-pinning'));
  });

  it('changes a prod build only: the others talk to other hosts', () => {
    for (const env of [undefined, 'local', 'staging']) {
      if (env === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
      else process.env.EXPO_PUBLIC_APP_ENV = env;
      assert.equal(withCertPinning({ ...CONFIG }).mods, undefined, String(env));
    }
    process.env.EXPO_PUBLIC_APP_ENV = 'prod';
    const { mods } = withCertPinning({ ...CONFIG });
    assert.equal(typeof mods?.ios?.infoPlist, 'function');
    assert.equal(typeof mods?.android?.manifest, 'function');
    assert.equal(typeof mods?.android?.dangerous, 'function');
  });

  it('pins the roots the ADR lists, both CAs, each a SHA-256', () => {
    const adr = readFileSync(
      new URL(
        '../../../docs/engineering/adr/0314-certificate-pinning-native-config.md',
        import.meta.url,
      ),
      'utf8',
    );
    const listed = [...adr.matchAll(/^\| ((?:GTS|ISRG) Root \w+) \| `([^`]+)` \|$/gm)];
    assert.deepEqual(
      PINS,
      listed.map(([, , pin]) => pin),
    );
    assert.equal(listed.filter(([, name]) => name.startsWith('GTS')).length, 4);
    assert.equal(listed.filter(([, name]) => name.startsWith('ISRG')).length, 4);
    for (const pin of PINS) assert.equal(Buffer.from(pin, 'base64').length, 32);
  });

  it('Android: only the api, HTTPS only, and the pins end a year after the build', () => {
    const xml = androidConfig(new Date('2027-02-28T20:00:00Z'));
    assert.match(xml, /<pin-set expiration="2028-02-28">/);
    assert.deepEqual(
      [...xml.matchAll(/<domain [^>]*>([^<]+)</g)].map((m) => m[1]),
      ['api.paisaroll.com'],
    );
    assert.match(xml, /<domain includeSubdomains="false">/);
    assert.deepEqual(
      [...xml.matchAll(/<pin digest="SHA-256">([^<]+)</g)].map((m) => m[1]),
      PINS,
    );
    // With this file Android ignores the manifest's own setting, so it has to say it too.
    assert.match(xml, /<base-config cleartextTrafficPermitted="false" \/>/);
    assert.match(xml, /<domain-config cleartextTrafficPermitted="false">/);
    // Phones' own CA lists stay in charge of what is trusted; nothing here widens them.
    assert.doesNotMatch(xml, /trust-anchors|overridePins/);
  });

  it('Android: the manifest names the file, and the file is written where it looks', () => {
    const manifest = pinAndroidManifest({ manifest: { application: [{ $: {} }] } });
    assert.equal(
      manifest.manifest.application[0].$['android:networkSecurityConfig'],
      '@xml/network_security_config',
    );
    assert.throws(() => pinAndroidManifest({ manifest: {} }), /no <application>/);

    const root = mkdtempSync(join(tmpdir(), 'pins-'));
    try {
      writeAndroidConfig(root, new Date('2027-01-01T00:00:00Z'));
      const file = join(root, 'app/src/main/res/xml/network_security_config.xml');
      assert.ok(existsSync(file));
      assert.equal(readFileSync(file, 'utf8'), androidConfig(new Date('2027-01-01T00:00:00Z')));
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it('iOS: only the api, and what the Info.plist already says stays', () => {
    const ats = pinInfoPlist({
      CFBundleName: 'PaisaRoll',
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false },
    });
    assert.deepEqual(ats, {
      CFBundleName: 'PaisaRoll',
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
        NSPinnedDomains: {
          'api.paisaroll.com': {
            NSIncludesSubdomains: false,
            NSPinnedCAIdentities: PINS.map((pin) => ({ 'SPKI-SHA256-BASE64': pin })),
          },
        },
      },
    });
  });
});
