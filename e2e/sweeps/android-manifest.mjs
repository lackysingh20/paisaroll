#!/usr/bin/env node
/**
 * Release manifest check (WS9 brief M3 item 11; MASVS L1 in docs/qa/masvs-l1-checklist.md).
 *
 * Reads an AndroidManifest.xml (the release build's merged manifest, which is what the APK
 * carries, libraries' permissions included) and fails on:
 *   - any permission not on the allowed list in store-policies.md §8, which keeps out SMS,
 *     contacts and the photo library (CLAUDE.md product rule 8) and whatever a library adds;
 *   - backup not off (MASVS-STORAGE-2), a debuggable build, or plain HTTP (MASVS-NETWORK-1),
 *     which only an end-to-end build may allow (`--e2e`; plugins/with-e2e-cleartext.js).
 *   - GWP-ASan turned off, which likewise only an end-to-end build may do (plugins/with-e2e-gwp-asan.js).
 * On a build's merged manifest (`checkBuild`, what the command runs) it also fails on:
 *   - a minimum SDK below Android 8 or a target below Play's requirement (MASVS-CODE-1);
 *   - an exported component that isn't listed here with its guard (MASVS-PLATFORM-1);
 *   - missing backup rules: from Android 12, `allowBackup="false"` alone doesn't stop a
 *     phone-to-phone transfer (MASVS-STORAGE-2).
 * It also prints every permission, the SDK levels and the exported components, for the record.
 * No dependencies; run with `node e2e/sweeps/android-manifest.mjs <AndroidManifest.xml> [--e2e]`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** store-policies.md §8: the allowed list. Anything else fails, whoever merged it in. */
export const ALLOWED = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.VIBRATE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECORD_AUDIO', // voice entry, asked at the first mic tap (§8; Q15)
  // expo-screen-capture registers its Android 14 capture callback at start-up and can't run
  // without it (run 50501446316). Install-time; it says a capture happened, no image access.
  'android.permission.DETECT_SCREEN_CAPTURE',
  // Push delivery, merged by Firebase Messaging and expo-notifications.
  'android.permission.WAKE_LOCK',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'com.google.android.c2dm.permission.RECEIVE',
  // Play Install Referrer: pre-fills an invite code (journeys J9).
  'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
  // androidx core's signature permission for the app's own unexported receivers (PROPOSED in §8).
  'com.paisaroll.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
];

/** Android 8+ (architecture.md §8; SH §18.3) and Play's target API (store-policies.md §10). */
const MIN_SDK = 26;
const TARGET_SDK = 36;

/**
 * Every component another app may reach, with the permission a caller must hold. MainActivity takes
 * the launcher and the app's links; only the system holds the other two permissions.
 */
export const EXPORTED = {
  'activity com.paisaroll.app.MainActivity': null,
  'receiver com.google.firebase.iid.FirebaseInstanceIdReceiver':
    'com.google.android.c2dm.permission.SEND',
  'receiver androidx.profileinstaller.ProfileInstallReceiver': 'android.permission.DUMP',
};

/**
 * expo-secure-store's rules: shared preferences only, without its own. The database (files/SQLite)
 * and MMKV (files/mmkv) aren't included, so neither leaves the phone.
 */
const BACKUP_RULES = {
  fullBackupContent: '@xml/secure_store_backup_rules', // Android 11 and lower
  dataExtractionRules: '@xml/secure_store_data_extraction_rules', // Android 12 and higher
};

const COMPONENTS = ['activity', 'activity-alias', 'service', 'receiver', 'provider'];

/** Attributes of every `<tag …>` in the text, in order. */
function tags(xml, tag) {
  return [...xml.matchAll(/<([\w:-]+)\b([^>]*?)\/?>/g)]
    .filter(([, name]) => name === tag)
    .map(([, , attrs]) =>
      Object.fromEntries(
        [...attrs.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)].map(([, k, v]) => [k, v]),
      ),
    );
}

/** The facts the check and the report need. */
export function read(xml) {
  const permissions = ['uses-permission', 'uses-permission-sdk-23']
    .flatMap((tag) => tags(xml, tag))
    .filter((a) => a['tools:node'] !== 'remove')
    .map((a) => a['android:name'])
    .sort();
  const application = tags(xml, 'application')[0] ?? {};
  const sdkTag = tags(xml, 'uses-sdk')[0] ?? {};
  const level = (v) => (v === undefined ? null : Number(v));
  const exportedTags = COMPONENTS.flatMap((tag) =>
    tags(xml, tag)
      .filter((a) => a['android:exported'] === 'true')
      .map((a) => [`${tag} ${a['android:name']}`, a['android:permission'] ?? null]),
  );
  const exported = exportedTags.map(([component]) => component);
  /** The permission a caller must hold, or null when any app may call it. */
  const guards = Object.fromEntries(exportedTags);
  return {
    permissions,
    application,
    sdk: {
      min: level(sdkTag['android:minSdkVersion']),
      target: level(sdkTag['android:targetSdkVersion']),
    },
    exported,
    guards,
  };
}

/** Problems, as short ids; empty when the manifest passes. */
export function check(facts, { e2e = false } = {}) {
  const problems = facts.permissions
    .filter((p) => !ALLOWED.includes(p))
    .map((p) => `permission ${p}`);
  const app = facts.application;
  if (app['android:allowBackup'] !== 'false') problems.push('allowBackup is not false');
  if (app['android:debuggable'] === 'true') problems.push('debuggable');
  if (app['android:usesCleartextTraffic'] === 'true' && !e2e) problems.push('usesCleartextTraffic');
  return problems;
}

/** `check`, plus what only a build's merged manifest can show. */
export function checkBuild(facts, options) {
  const problems = check(facts, options);
  const { min, target } = facts.sdk;
  if (min === null || min < MIN_SDK)
    problems.push(`minSdkVersion ${min ?? 'not set'}, needs ${MIN_SDK}`);
  if (target === null || target < TARGET_SDK)
    problems.push(`targetSdkVersion ${target ?? 'not set'}, needs ${TARGET_SDK}`);
  for (const component of facts.exported) {
    if (EXPORTED[component] !== facts.guards[component])
      problems.push(`exported ${component}, guarded by ${facts.guards[component] ?? 'nothing'}`);
  }
  for (const [name, rules] of Object.entries(BACKUP_RULES)) {
    if (facts.application[`android:${name}`] !== rules) problems.push(`${name} is not ${rules}`);
  }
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
  const problems = checkBuild(facts, { e2e: process.argv.includes('--e2e') });
  out(`SDK: min ${facts.sdk.min ?? 'not set'}, target ${facts.sdk.target ?? 'not set'}`);
  out(`Permissions (${facts.permissions.length}):\n  ${facts.permissions.join('\n  ')}`);
  const exported = facts.exported.map((c) => `${c}, guarded by ${facts.guards[c] ?? 'nothing'}`);
  out(`Exported components (${exported.length}):\n  ${exported.join('\n  ')}`);
  for (const problem of problems) console.error(`✗ ${problem}`);
  out(problems.length ? `${problems.length} problem(s)` : 'Manifest check passed');
  process.exit(problems.length ? 1 : 0);
}
