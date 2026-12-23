/** Proves the manifest check catches what it must. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ALLOWED, check, read } from './android-manifest.mjs';

const manifest = ({ permissions = [], application = '', components = '', sdk = '' } = {}) => `
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools" package="com.paisaroll.app">
  ${sdk}
  ${permissions.map((p) => `<uses-permission android:name="${p}"/>`).join('\n  ')}
  <application android:name=".MainApplication"
      android:allowBackup="false" ${application}>
    <activity android:name=".MainActivity" android:exported="true"/>
    ${components}
  </application>
</manifest>`;

test('every permission on the allowed list passes (store-policies §8)', () => {
  const xml = manifest({
    permissions: [
      'android.permission.INTERNET',
      'android.permission.ACCESS_NETWORK_STATE',
      'android.permission.VIBRATE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.RECORD_AUDIO',
      // expo-screen-capture can't start without it on Android 14+ (run 50501446316).
      'android.permission.DETECT_SCREEN_CAPTURE',
      'android.permission.WAKE_LOCK',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'com.google.android.c2dm.permission.RECEIVE',
      'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
      'com.paisaroll.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
    ],
  });
  assert.deepEqual(check(read(xml)), []);
});

test('anything not on the allowed list fails, as libraries merge in (release run 50498683962)', () => {
  for (const name of [
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.USE_BIOMETRIC',
    'android.permission.READ_APP_BADGE',
    'com.sec.android.provider.badge.permission.WRITE',
    'com.google.android.gms.permission.AD_ID',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'com.other.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
  ])
    assert.deepEqual(check(read(manifest({ permissions: [name] }))), [`permission ${name}`], name);
});

test('catches SMS, contacts, photo-library, overlay and other blocked permissions', () => {
  for (const name of [
    'android.permission.READ_SMS',
    'android.permission.RECEIVE_SMS',
    'android.permission.READ_CONTACTS',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.READ_MEDIA_IMAGES',
    'android.permission.SYSTEM_ALERT_WINDOW',
    'android.permission.CAMERA',
    'android.permission.ACCESS_FINE_LOCATION',
  ])
    assert.deepEqual(check(read(manifest({ permissions: [name] }))), [`permission ${name}`], name);
});

test('a permission marked tools:node="remove" (a source manifest) is not requested', () => {
  const xml = manifest().replace(
    '<application',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" tools:node="remove"/>\n  <application',
  );
  assert.deepEqual(read(xml).permissions, []);
  assert.deepEqual(check(read(xml)), []);
});

test('backup on, or missing, fails; debuggable fails', () => {
  const on = manifest().replace('android:allowBackup="false"', 'android:allowBackup="true"');
  assert.deepEqual(check(read(on)), ['allowBackup is not false']);
  const missing = manifest().replace('android:allowBackup="false"', '');
  assert.deepEqual(check(read(missing)), ['allowBackup is not false']);
  const debuggable = manifest({ application: 'android:debuggable="true"' });
  assert.deepEqual(check(read(debuggable)), ['debuggable']);
});

test('cleartext fails, except in an end-to-end build that asks for it', () => {
  const xml = manifest({ application: 'android:usesCleartextTraffic="true"' });
  assert.deepEqual(check(read(xml)), ['usesCleartextTraffic']);
  assert.deepEqual(check(read(xml), { e2e: true }), []);
});

test('GWP-ASan off passes in every build (T2; conflict-log row 106; plugins/with-e2e-gwp-asan.js)', () => {
  const xml = manifest({ application: 'android:gwpAsanMode="never"' });
  assert.deepEqual(check(read(xml)), []);
  assert.deepEqual(check(read(xml), { e2e: true }), []);
});

test('reads SDK levels and exported components for the report', () => {
  const xml = manifest({
    sdk: '<uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>',
    components: `<service android:name="a.Hidden" android:exported="false"/>
    <receiver
        android:name="b.Open"
        android:exported="true"/>`,
  });
  const facts = read(xml);
  assert.deepEqual(facts.sdk, { min: 24, target: 36 });
  assert.deepEqual(facts.exported, ['activity .MainActivity', 'receiver b.Open']);
});

test('reads the permission that guards each exported component (MASVS-PLATFORM-1)', () => {
  const xml = manifest({
    components: `<receiver android:name="c.Guarded" android:exported="true"
        android:permission="com.google.android.c2dm.permission.SEND"/>`,
  });
  assert.deepEqual(read(xml).guards, {
    'activity .MainActivity': null,
    'receiver c.Guarded': 'com.google.android.c2dm.permission.SEND',
  });
});

test('a permission asked for only on newer Android versions counts too (<uses-permission-sdk-23>)', () => {
  const xml = manifest().replace(
    '<application',
    '<uses-permission-sdk-23 android:name="android.permission.READ_CONTACTS"/>\n  <application',
  );
  assert.deepEqual(check(read(xml)), ['permission android.permission.READ_CONTACTS']);
});

test('app.json removes the advertising ID, whichever library asks for it (store-policies §8)', () => {
  const app = JSON.parse(readFileSync(new URL('../../apps/mobile/app.json', import.meta.url)));
  const blocked = app.expo.android.blockedPermissions;
  assert.ok(blocked.includes('com.google.android.gms.permission.AD_ID'));
  assert.deepEqual(
    blocked.filter((p) => ALLOWED.includes(p)),
    [],
    'nothing the app needs is blocked',
  );
});
