/** Proves the manifest check catches what it must. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { check, read } from './android-manifest.mjs';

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

test('a clean release manifest passes', () => {
  const xml = manifest({
    permissions: ['android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS'],
  });
  assert.deepEqual(check(read(xml)), []);
});

test('catches SMS, contacts, photo-library, overlay and other forbidden permissions', () => {
  for (const name of [
    'android.permission.READ_SMS',
    'android.permission.RECEIVE_SMS',
    'android.permission.READ_CONTACTS',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.READ_MEDIA_IMAGES',
    'android.permission.SYSTEM_ALERT_WINDOW',
    'android.permission.RECORD_AUDIO',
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
