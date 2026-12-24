/**
 * No keys in the app (environments.md §7: nothing secret is bundled): whatever ships in the JS bundle or the app
 * config can be read by anyone who downloads it. Fails on:
 * - a value in a known key format (Google, AWS, GitHub, Stripe, RevenueCat, Expo, Sentry, a JWT, a private key…)
 *   in any bundle, Hermes bytecode included, and in app.json and eas.json
 * - in a bundle exported with --no-bytecode, and in the config, any other quoted value that looks
 *   random (20 or more letters and digits), unless PUBLIC lists it
 * - an EXPO_PUBLIC_ variable that PUBLIC_VARIABLES doesn't list: Expo copies its value into the bundle
 * A finding shows only the start and length of the value, as CI's logs are public.
 *
 * Limits: random-looking values are judged in the plain bundle only (`build` makes it for Android), as
 * bytecode keeps no quotes. It can't see a short password, a key split in pieces, or the native code.
 *
 * Usage: node e2e/sweeps/bundle-secrets.mjs <expo export dir>...
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROOT } from './user-text.mjs';

const APP = join(ROOT, 'apps/mobile');

/**
 * Letters with digits in two or more places. A name such as `PgBigSerial53Builder` has its digits
 * together; a random value of this length rarely does.
 */
const looksRandom = (text) =>
  /[A-Za-z]/.test(text) && text.match(/\d+/g)?.length >= 2 && new Set(text).size >= 10;

/**
 * Formats that need nothing around them, so they also work inside bytecode, where one string runs
 * into the next. A loose one also needs `looksRandom`: "never_ask_again…" starts one by chance.
 */
const FORMATS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['Google API key', /AIza[\w-]{35}/g],
  ['Google OAuth secret', /GOCSPX-[\w-]{20,}/g],
  ['AWS key id', /(?:AKIA|ASIA)[0-9A-Z]{16}/g],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{40,}/g],
  ['Slack token', /xox[abeoprs]-[\w-]{10,}/g],
  [
    'Stripe or RevenueCat secret key',
    /(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|sk_[A-Za-z0-9]{24,}/g,
    looksRandom,
  ],
  ['PostHog personal key', /phx_[A-Za-z0-9]{20,}/g],
  ['Sentry auth token', /sntry[su]_[\w=+/-]{20,}/g],
  ['Expo token', /(?:ExponentPushToken|ExpoPushToken)\[[\w-]{10,}\]/g],
  ['SendGrid key', /SG\.[\w-]{16,}\.[\w-]{16,}/g],
  ['JWT', /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g],
  ['sign-in inside a URL', /[a-z][a-z0-9+.-]*:\/\/[^\s/"'`@]+@[\w.-]+(?::\d+)?(?:\/[\w-]*)?/g],
];

/** Public by design. Add one only with the reason it is safe in anyone's hands. */
export const PUBLIC = [
  {
    what: 'Sentry DSN',
    pattern: /^https:\/\/[0-9a-f]{32}@[\w.-]+\.sentry\.io\/\d*$/,
    why: 'it can only send crash reports in, never read them',
  },
  {
    what: 'PostHog project key',
    pattern: /^phc_[A-Za-z0-9]{20,}$/,
    why: 'it can only send events in, never read them',
  },
];

/** The build-time values that go into the bundle. */
export const PUBLIC_VARIABLES = {
  EXPO_PUBLIC_API_URL: 'an address, not a key',
  EXPO_PUBLIC_APP_ENV: 'local, staging or prod',
  EXPO_PUBLIC_SENTRY_DSN: 'public by design, see PUBLIC',
  EXPO_PUBLIC_POSTHOG_KEY: 'public by design, see PUBLIC',
  EXPO_PUBLIC_STORYBOOK_ENABLED: 'a switch',
};

/** Random-looking values that packages carry and that open nothing. */
const HARMLESS = [
  // Metro names every image and font by the hash of its contents.
  /registerAsset\(\{[^{}]*\}\)/g,
  // Made-up sample values in the attribute list of @sentry/conventions.
  /visibility:"(?:public|internal)",(?:hasDynamicSuffix:!\d,)?example:(?:"[^"]*"|\[[^\]]*\])/g,
  // The hash of the workbook our benchmarks came from.
  /sha256:"[0-9a-f]{64}"/g,
  // Character tables of the URL parser: long runs of zero bits.
  /"(?=[\w+/=]*A{16})[\w+/=]{200,}"/g,
  // The namespaces every UUID library carries (RFC 9562 §6.6).
  /6ba7b81[0-4]-9dad-11d1-80b4-00c04fd430c8/g,
  // nanoid's alphabet.
  /useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict/g,
];

const isPublic = (text) => PUBLIC.some((p) => p.pattern.test(text));

/** What `text` holds that is shaped like a key. `quoted`: also judge every quoted value. */
export function problems(text, { quoted = true } = {}) {
  const found = [];
  const add = (kind, value, at) => {
    const known = found.some((f) => at < f.at + f.length && f.at < at + value.length);
    if (!known && !isPublic(value)) {
      found.push({ kind, at, length: value.length, start: value.slice(0, 4) });
    }
  };
  for (const [kind, format, also = () => true] of FORMATS) {
    for (const m of text.matchAll(format)) if (also(m[0])) add(kind, m[0], m.index);
  }
  if (!quoted) return found;
  // Same length, so `at` still points into the file.
  const rest = HARMLESS.reduce((t, h) => t.replace(h, (m) => ' '.repeat(m.length)), text);
  for (const m of rest.matchAll(/(["'`])([\w+/=-]{20,})\1/g)) {
    if (looksRandom(m[2])) add('random-looking value', m[2], m.index + 1);
  }
  return found;
}

/** Every EXPO_PUBLIC_ name in `text` that isn't listed as safe to publish. */
export const unlistedVariables = (text) =>
  [...new Set(text.match(/EXPO_PUBLIC_\w+/g) ?? [])].filter((v) => !(v in PUBLIC_VARIABLES));

/** The bundles of an `expo export` folder, without their source maps. */
export function bundles(dir) {
  const js = join(dir, '_expo/static/js');
  if (!existsSync(js)) return [];
  return readdirSync(js, { recursive: true })
    .filter((f) => /\.(?:js|hbc)$/.test(f))
    .map((f) => join(js, f));
}

const SKIP = /^(?:node_modules|dist|android|ios|\.expo|\.turbo)$/;
const sources = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? SKIP.test(e.name)
        ? []
        : sources(join(dir, e.name))
      : /\.[cm]?[jt]sx?$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );

export function check(dirs, app = APP) {
  const lines = [];
  let ok = true;
  const fail = (line) => {
    ok = false;
    lines.push(line);
  };
  const report = (path, text, options) => {
    for (const p of problems(text, options)) {
      fail(`${path} at ${p.at}: ${p.kind}, "${p.start}…" (${p.length} characters)`);
    }
  };
  let plain = 0;
  for (const dir of dirs) {
    const files = bundles(dir);
    if (files.length === 0) fail(`no bundles in ${dir}`);
    for (const file of files) {
      const quoted = file.endsWith('.js');
      if (quoted) plain += 1;
      report(file, readFileSync(file, quoted ? 'utf8' : 'latin1'), { quoted });
    }
  }
  if (plain === 0) fail('no plain bundle: export one with --no-bytecode');
  for (const name of ['app.json', 'eas.json']) {
    const file = join(app, name);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    report(file, text);
    for (const v of unlistedVariables(text)) fail(`${file}: ${v} is not in PUBLIC_VARIABLES`);
  }
  for (const file of sources(app)) {
    for (const v of unlistedVariables(readFileSync(file, 'utf8'))) {
      fail(`${file}: ${v} is not in PUBLIC_VARIABLES`);
    }
  }
  if (ok) lines.push('no keys in the bundles, the app config or the build variables');
  return { ok, lines };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2);
  if (dirs.length === 0) {
    console.error('Usage: node e2e/sweeps/bundle-secrets.mjs <expo export dir>...');
    process.exit(2);
  }
  const { ok, lines } = check(dirs);
  for (const line of lines) console.log(`bundle-secrets: ${line}`);
  process.exitCode = ok ? 0 : 1;
}
