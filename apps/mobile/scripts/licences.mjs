// Writes src/features/you/data/licences.json for the open-source licences screen (PRD §10.9): the
// packages the app ships, with version, licence and licence text. "Ships" means every package with
// code in the exported JS bundles (from their source maps), plus the app's own dependencies, which
// covers native-only modules, plus the icon fonts in assets/fonts (ADR 0311) and the 3D emoji in assets/art. Workspace packages (@paisaroll/*) are ours and not listed.
//   node scripts/licences.mjs <export dir>          write the file (run by `licences:generate`)
//   node scripts/licences.mjs --check <export dir>  fail if the file is out of date (run by `build`)
// It also writes licences-shared.json beside it, which is what the app bundles: the same list with each
// paragraph kept once, because most licences repeat the same few texts.
// The export dir comes from `expo export --source-maps`.
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(app, '../..');
const target = join(app, 'src/features/you/data/licences.json');
const sharedTarget = join(app, 'src/features/you/data/licences-shared.json');
const check = process.argv.includes('--check');
const exportDir = process.argv.slice(2).find((a) => a !== '--check');
if (!exportDir) {
  console.error('Usage: node scripts/licences.mjs [--check] <expo export dir with source maps>');
  process.exit(2);
}

/** Package folders with code in the bundles: each source path up to its last node_modules/<name>. */
function bundledPackageDirs(dir) {
  const js = join(dir, '_expo/static/js');
  const maps = existsSync(js)
    ? readdirSync(js).flatMap((platform) =>
        readdirSync(join(js, platform))
          .filter((f) => f.endsWith('.map'))
          .map((f) => join(js, platform, f)),
      )
    : [];
  if (maps.length === 0) throw new Error(`No source maps in ${js}: export with --source-maps`);
  const dirs = new Set();
  for (const map of maps) {
    for (const source of JSON.parse(readFileSync(map, 'utf8')).sources) {
      const at = source.lastIndexOf('node_modules/');
      if (at < 0) continue;
      const parts = source.slice(at + 'node_modules/'.length).split('/');
      const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
      dirs.add(join(root, source.slice(0, at), 'node_modules', name));
    }
  }
  return dirs;
}

/** The app's own dependencies, resolved as Node would from the app folder. */
function directDependencyDirs() {
  const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  return Object.keys(pkg.dependencies).map((name) => {
    const file = join(app, 'node_modules', name, 'package.json');
    if (!existsSync(file)) throw new Error(`${name} is not installed: run pnpm install`);
    return dirname(realpathSync(file));
  });
}

function licenceOf(pkg) {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license?.type) return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => l.type ?? l).join(' OR ');
  return 'UNKNOWN';
}

function licenceText(dir) {
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
  return file ? readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim() : null;
}

const packages = new Map();
for (const dir of [...bundledPackageDirs(exportDir), ...directDependencyDirs()]) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (!pkg.name || pkg.name.startsWith('@paisaroll/')) continue;
  packages.set(`${pkg.name}@${pkg.version}`, {
    name: pkg.name,
    version: pkg.version,
    licence: licenceOf(pkg),
    text: licenceText(dir),
  });
}
// Not an npm package: the subset of Google's Material Symbols Rounded embedded as the icon fonts.
packages.set('material-symbols-rounded', {
  name: 'Material Symbols Rounded',
  version: '2.978',
  licence: 'Apache-2.0',
  text: readFileSync(join(app, 'assets/fonts/MaterialSymbols-LICENSE.txt'), 'utf8').trim(),
});
// Not an npm package either: Microsoft's 3D emoji in assets/art (conflict-log 97). It has no version.
packages.set('fluent-emoji', {
  name: 'Fluent Emoji',
  version: '3D',
  licence: 'MIT',
  text: readFileSync(join(app, 'scripts/FluentEmoji-LICENSE.txt'), 'utf8').trim(),
});
const list = [...packages.values()].sort((a, b) =>
  a.name === b.name ? a.version.localeCompare(b.version) : a.name.localeCompare(b.name),
);

/** Each text as the numbers of its paragraphs, "0 5 7" (`data/licences.ts` joins them again). */
function shareParagraphs(licences) {
  const numbers = new Map();
  const numberOf = (paragraph) => {
    if (!numbers.has(paragraph)) numbers.set(paragraph, numbers.size);
    return numbers.get(paragraph);
  };
  const packages = licences.map((p) => ({
    ...p,
    text: p.text?.split('\n\n').map(numberOf).join(' ') ?? null,
  }));
  return { paragraphs: [...numbers.keys()], packages };
}

const files = [
  [target, `${JSON.stringify(list, null, 2)}\n`],
  [sharedTarget, `${JSON.stringify(shareParagraphs(list), null, 2)}\n`],
];

if (check) {
  const current = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
  if (files.some(([file, json]) => current(file) !== json)) {
    console.error('licences: out of date. Run pnpm --filter @paisaroll/mobile licences:generate');
    process.exit(1);
  }
  console.log(`licences: match the build (${list.length} packages)`);
} else {
  for (const [file, json] of files) writeFileSync(file, json);
  console.log(`licences: wrote ${list.length} packages to ${target}`);
}
