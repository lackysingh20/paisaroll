/** Proves the Info.plist check catches what it must. `node --test 'e2e/sweeps/*.test.mjs'`. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { check, read } from './ios-info-plist.mjs';

const plist = ({ keys = '', ats = '<key>NSAllowsArbitraryLoads</key><false/>' } = {}) => `
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>com.paisaroll.app</string>
  ${keys}
  <key>NSAppTransportSecurity</key>
  <dict>
    ${ats}
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>`;

const usage = (key) => `<key>${key}</key>\n  <string>Why we ask.</string>`;

test('the voice-entry usage strings on the allowed list pass (store-policies §8)', () => {
  const xml = plist({
    keys: [
      usage('NSMicrophoneUsageDescription'),
      usage('NSSpeechRecognitionUsageDescription'),
    ].join('\n  '),
  });
  assert.deepEqual(check(read(xml)), []);
});

test('every other usage string fails: photos, contacts, camera, location, tracking, Face ID', () => {
  for (const key of [
    'NSPhotoLibraryUsageDescription',
    'NSPhotoLibraryAddUsageDescription',
    'NSContactsUsageDescription',
    'NSCameraUsageDescription',
    'NSLocationWhenInUseUsageDescription',
    'NSUserTrackingUsageDescription',
    'NSFaceIDUsageDescription',
  ])
    assert.deepEqual(check(read(plist({ keys: usage(key) }))), [`usage ${key}`], key);
});

test('ATS: arbitrary loads or an exception domain fails; local networking is reported only', () => {
  const arbitrary = plist({ ats: '<key>NSAllowsArbitraryLoads</key><true/>' });
  assert.deepEqual(check(read(arbitrary)), ['NSAllowsArbitraryLoads']);
  const exception = plist({
    ats: '<key>NSExceptionDomains</key><dict><key>example.com</key><dict></dict></dict>',
  });
  assert.deepEqual(check(read(exception)), ['NSExceptionDomains']);
  const facts = read(plist());
  assert.equal(facts.localNetworking, true);
  assert.deepEqual(check(facts), []);
});

test('a store build must not allow local networking (conflict-log 107, M8)', () => {
  const facts = read(plist());
  assert.deepEqual(check(facts), []);
  assert.deepEqual(check(facts, { store: true }), ['NSAllowsLocalNetworking']);
  assert.deepEqual(check({ ...facts, localNetworking: false }, { store: true }), []);
});
