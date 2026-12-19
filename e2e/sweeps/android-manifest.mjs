#!/usr/bin/env node
/**
 * Release manifest check (WS9 brief M3 item 11; MASVS L1 in docs/qa/masvs-l1-checklist.md).
 *
 * Reads an AndroidManifest.xml (the release build's merged manifest, which is what the APK
 * carries, libraries' permissions included) and fails on:
 *   - a forbidden permission: SMS, contacts and the photo library (CLAUDE.md product rule 8), and
 *     others V1 has no use for (overlay, camera, mic until Q15, location, phone);
 *   - backup not off (MASVS-STORAGE-2), a debuggable build, or plain HTTP (MASVS-NETWORK-1),
 *     which only an end-to-end build may allow (`--e2e`; plugins/with-e2e-cleartext.js).
 * It also prints every permission, the SDK levels and the exported components, for the record.
 * No dependencies; run with `node e2e/sweeps/android-manifest.mjs <AndroidManifest.xml> [--e2e]`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const P = 'android.permission.';
export const FORBIDDEN = [
  'READ_SMS',
  'RECEIVE_SMS',
  'SEND_SMS',
  'RECEIVE_MMS',
  'READ_CONTACTS',
  'WRITE_CONTACTS',
  'GET_ACCOUNTS',
  'READ_EXTERNAL_STORAGE',
  'WRITE_EXTERNAL_STORAGE',
  'MANAGE_EXTERNAL_STORAGE',
  'READ_MEDIA_IMAGES',
  'READ_MEDIA_VIDEO',
  'READ_MEDIA_VISUAL_USER_SELECTED',
  'ACCESS_MEDIA_LOCATION',
  'SYSTEM_ALERT_WINDOW',
  'CAMERA',
  'RECORD_AUDIO',
  'ACCESS_FINE_LOCATION',
  'ACCESS_COARSE_LOCATION',
  'ACCESS_BACKGROUND_LOCATION',
  'READ_PHONE_STATE',
  'READ_PHONE_NUMBERS',
  'READ_CALL_LOG',
  'QUERY_ALL_PACKAGES',
].map((name) => P + name);

const COMPONENTS = ['activity', 'activity-alias', 'service', 'receiver', 'provider'];

/** Attributes of every `<tag …>` in the text, in order. */
function tags(xml, tag) {
  const re = new RegExp(`<${tag}\\b([^>]*?)/?>`, 'g');
  return [...xml.matchAll(re)].map(([, attrs]) =>
    Object.fromEntries(
      [...attrs.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)].map(([, k, v]) => [k, v]),
    ),
  );
}

/** The facts the check and the report need. */
export function read(xml) {
  const permissions = tags(xml, 'uses-permission')
    .filter((a) => a['tools:node'] !== 'remove')
    .map((a) => a['android:name'])
    .sort();
  const application = tags(xml, 'application')[0] ?? {};
  const sdkTag = tags(xml, 'uses-sdk')[0] ?? {};
  const level = (v) => (v === undefined ? null : Number(v));
  const exported = COMPONENTS.flatMap((tag) =>
    tags(xml, tag)
      .filter((a) => a['android:exported'] === 'true')
      .map((a) => `${tag} ${a['android:name']}`),
  );
  return {
    permissions,
    application,
    sdk: {
      min: level(sdkTag['android:minSdkVersion']),
      target: level(sdkTag['android:targetSdkVersion']),
    },
    exported,
  };
}

/** Problems, as short ids; empty when the manifest passes. */
export function check(facts, { e2e = false } = {}) {
  const problems = facts.permissions
    .filter((p) => FORBIDDEN.includes(p))
    .map((p) => `permission ${p}`);
  const app = facts.application;
  if (app['android:allowBackup'] !== 'false') problems.push('allowBackup is not false');
  if (app['android:debuggable'] === 'true') problems.push('debuggable');
  if (app['android:usesCleartextTraffic'] === 'true' && !e2e) problems.push('usesCleartextTraffic');
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: android-manifest.mjs <AndroidManifest.xml> [--e2e]');
    process.exit(2);
  }
  const out = (line) => process.stdout.write(`${line}\n`);
  const facts = read(readFileSync(file, 'utf8'));
  const problems = check(facts, { e2e: process.argv.includes('--e2e') });
  out(`SDK: min ${facts.sdk.min ?? 'not set'}, target ${facts.sdk.target ?? 'not set'}`);
  out(`Permissions (${facts.permissions.length}):\n  ${facts.permissions.join('\n  ')}`);
  out(`Exported components (${facts.exported.length}):\n  ${facts.exported.join('\n  ')}`);
  for (const problem of problems) console.error(`✗ ${problem}`);
  out(problems.length ? `${problems.length} problem(s)` : 'Manifest check passed');
  process.exit(problems.length ? 1 : 0);
}
