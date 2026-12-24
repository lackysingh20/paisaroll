/**
 * Store builds only (`EXPO_PUBLIC_APP_ENV=prod` at prebuild; ADR 0314, MASVS-NETWORK-2): the app
 * talks to api.paisaroll.com only if its certificate comes from Google Trust Services or Let's
 * Encrypt, the two CAs Google may use for it. Roots only, never a leaf or an intermediate.
 * A wrong list cuts every installed app off, so check both CAs' roots before each store release.
 */
const { withAndroidManifest, withDangerousMod, withInfoPlist } = require('expo/config-plugins');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const HOST = 'api.paisaroll.com';

/** SHA-256 of each root's public key (the ADR says where they come from and when they were read). */
const PINS = [
  'hxqRlPTu1bMS/0DITB1SSu0vd4u/8l8TjPgfaAp63Gc=', // GTS Root R1
  'Vfd95BwDeSQo+NUYxVEEIlvkOlWY2SalKK1lPhzOx78=', // GTS Root R2
  'QXnt2YHvdHR3tJYmQIr0Paosp6t/nggsEGD4QJZ3Q0g=', // GTS Root R3
  'mEflZT5enoR1FuXLgYYGqnVEoZvmf9c2bVBpiOjYQ0c=', // GTS Root R4
  'C5+lpZ7tcVwmwQIMcRtPbsQtWLABXhQzejna0wHFr8M=', // ISRG Root X1
  'diGVwiVYbubAI3RW4hB9xU8e/CH2GnkuvVFZE8zmgzI=', // ISRG Root X2
  'sCkq5UWXjg+7mKu9lMhhYF5bGLsy7VI/UNW3tccdR7w=', // ISRG Root YE
  'fk6IOKit1ild5647BH06ujSIq5XbCgqlbYl6ANhhi88=', // ISRG Root YR
];

/** Android's pins stop a year after the build, so a phone that never updates isn't cut off. */
function androidConfig(builtAt) {
  const end = new Date(builtAt);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="false">${HOST}</domain>
    <pin-set expiration="${end.toISOString().slice(0, 10)}">
${PINS.map((pin) => `      <pin digest="SHA-256">${pin}</pin>`).join('\n')}
    </pin-set>
  </domain-config>
</network-security-config>
`;
}

function writeAndroidConfig(androidRoot, builtAt) {
  const dir = join(androidRoot, 'app/src/main/res/xml');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'network_security_config.xml'), androidConfig(builtAt));
}

function pinAndroidManifest(manifest) {
  const app = manifest.manifest.application?.[0];
  if (!app) throw new Error('withCertPinning: AndroidManifest has no <application>');
  app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
  return manifest;
}

function pinInfoPlist(plist) {
  plist.NSAppTransportSecurity = {
    ...plist.NSAppTransportSecurity,
    NSPinnedDomains: {
      [HOST]: {
        NSIncludesSubdomains: false,
        NSPinnedCAIdentities: PINS.map((pin) => ({ 'SPKI-SHA256-BASE64': pin })),
      },
    },
  };
  return plist;
}

module.exports = function withCertPinning(config) {
  if (process.env.EXPO_PUBLIC_APP_ENV !== 'prod') return config;
  config = withInfoPlist(config, (mod) => {
    mod.modResults = pinInfoPlist(mod.modResults);
    return mod;
  });
  config = withAndroidManifest(config, (mod) => {
    mod.modResults = pinAndroidManifest(mod.modResults);
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    (mod) => {
      writeAndroidConfig(mod.modRequest.platformProjectRoot, new Date());
      return mod;
    },
  ]);
};
Object.assign(module.exports, {
  PINS,
  androidConfig,
  pinAndroidManifest,
  pinInfoPlist,
  writeAndroidConfig,
});
