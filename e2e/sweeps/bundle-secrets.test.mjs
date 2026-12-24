import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { check, problems, PUBLIC, PUBLIC_VARIABLES, unlistedVariables } from './bundle-secrets.mjs';

// Every key here is made up, and joined at run time so that no scanner of this file takes it for one.
const RANDOM = 'q7Rt2XvB9kLm4NpZ8wYs3HdF6';
const KEYS = {
  'private key': ['-----BEGIN RSA', 'PRIVATE KEY-----'].join(' '),
  'Google API key': 'AIza' + `${RANDOM}q7Rt2XvB9k`,
  'Google OAuth secret': 'GOCSPX-' + RANDOM,
  'AWS key id': 'AKIA' + 'Q7RT2XVB9KLM4NPZ',
  'GitHub token': 'ghp_' + `${RANDOM}q7Rt2XvB9kL`,
  'Slack token': 'xoxb-' + '7284-' + RANDOM,
  'Stripe or RevenueCat secret key': 'sk_' + RANDOM,
  'PostHog personal key': 'phx_' + RANDOM,
  'Sentry auth token': 'sntrys_' + RANDOM,
  'Expo token': 'ExponentPushToken[' + 'q7Rt2XvB9kLm4NpZ8wYs3H]',
  'SendGrid key': `SG.${RANDOM}.` + RANDOM,
  JWT: ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0In0', RANDOM].join('.'),
  'sign-in inside a URL': 'postgres://app:' + 'hunter2@10.0.0.3:5432/paisaroll',
};
const DSN = 'https://0123456789abcdef0123456789abcdef@' + 'o1.ingest.de.sentry.io/42';
const kinds = (text, options) => problems(text, options).map((p) => p.kind);

for (const [kind, key] of Object.entries(KEYS)) {
  test(`finds a ${kind}, in plain code and run into other text as in bytecode`, () => {
    assert.deepEqual(kinds(`var k="${key}";`), [kind]);
    assert.deepEqual(kinds(`addListener${key} (`, { quoted: false }), [kind]);
  });
}

test('finds a quoted value that looks random, whatever the quotes', () => {
  for (const q of ['"', "'", '`']) {
    assert.deepEqual(kinds(`{authkey:${q}${RANDOM}${q}}`), ['random-looking value']);
  }
  assert.deepEqual(kinds('x="4ed8921547276f1eda97a9759d720041"'), ['random-looking value']);
});

test('leaves names, keys of words and short values alone', () => {
  for (const text of [
    '"PgBigSerial53Builder"',
    '"CLOUDFLARE_R2_REQUEST_DELIMITER"',
    '"culture.is_24_hour_format"',
    '"shouldShowHintForAnyone"',
    '"2026-12-24"',
    '"a1b2c3"',
  ]) {
    assert.deepEqual(problems(text), [], text);
  }
  assert.deepEqual(problems('never_ask_againitReactNativeNavigationPanResponder'), []);
});

test('lets through file hashes and sample values, and nothing next to them', () => {
  const hash = '4ed8921547276f1eda97a9759d720041';
  const asset = `registerAsset({name:"bell",hash:"${hash}",fileHashes:["${hash}"]})`;
  const sample = `{visibility:"public",example:"${hash}"}`;
  assert.deepEqual(problems(`${asset};${sample}`), []);
  assert.equal(problems(`${asset};k="${hash}"`).length, 1);
});

test('lets through the public ids, each with a reason, and not their lookalikes', () => {
  assert.deepEqual(problems(`dsn="${DSN}",key="phc_${RANDOM}"`), []);
  // The old kind of DSN had a secret half.
  assert.equal(problems(`"${DSN.replace('@', ':' + RANDOM + '@')}"`).length, 1);
  assert.equal(problems(`"${DSN.replace('sentry.io', 'evil.example')}"`).length, 1);
  for (const { what, why } of PUBLIC) assert.ok(why.length > 10, what);
  for (const [name, why] of Object.entries(PUBLIC_VARIABLES)) assert.ok(why.length > 5, name);
});

test('never prints the value', () => {
  const [found] = problems(`k="${RANDOM}"`);
  assert.equal(found.start, RANDOM.slice(0, 4));
  assert.ok(!JSON.stringify(found).includes(RANDOM.slice(0, 5)));
});

test('a build variable must be listed as public', () => {
  assert.deepEqual(unlistedVariables('process.env.EXPO_PUBLIC_API_URL'), []);
  assert.deepEqual(unlistedVariables('process.env.EXPO_PUBLIC_MSG91_KEY'), [
    'EXPO_PUBLIC_MSG91_KEY',
  ]);
});

/** An export folder with these bundles, and an app folder with these files. */
function setUp(bundles, app = { 'app.json': '{}' }) {
  const root = mkdtempSync(join(tmpdir(), 'bundle-secrets-'));
  const js = join(root, 'dist/_expo/static/js/android');
  mkdirSync(js, { recursive: true });
  mkdirSync(join(root, 'app'));
  for (const [name, text] of Object.entries(bundles)) writeFileSync(join(js, name), text);
  for (const [name, text] of Object.entries(app)) writeFileSync(join(root, 'app', name), text);
  return [[join(root, 'dist')], join(root, 'app')];
}

test('passes a clean export', () => {
  assert.equal(check(...setUp({ 'e.js': 'var a="hello"', 'e.hbc': '\xc6\x1f hello' })).ok, true);
});

test('fails on a key in the bundle, the bytecode, the app config, eas.json or the source', () => {
  const clean = { 'e.js': '' };
  const google = `"${KEYS['Google API key']}"`;
  for (const [bundles, app] of [
    [{ 'e.js': `k=${google}` }],
    [{ ...clean, 'e.hbc': `\xc6\x1f${google}\xff` }],
    [clean, { 'app.json': `{"extra":{"maps":${google}}}` }],
    [clean, { 'app.json': '{}', 'eas.json': `{"env":{"SMS":"${RANDOM}"}}` }],
    [clean, { 'app.json': '{}', 'eas.json': '{"env":{"EXPO_PUBLIC_SMS_KEY":"x"}}' }],
    [clean, { 'app.json': '{}', 'sms.ts': 'process.env.EXPO_PUBLIC_SMS_KEY' }],
  ]) {
    assert.equal(check(...setUp(bundles, app)).ok, false);
  }
});

test('fails when there is nothing to read, or no plain bundle', () => {
  assert.equal(check(...setUp({})).ok, false);
  assert.equal(check(...setUp({ 'e.hbc': 'x' })).ok, false);
});
