/**
 * Every production dependency in pnpm-lock.yaml must be in THIRD-PARTY-NOTICES.md with its licence,
 * and that licence must be allowed by docs/engineering/licences.md.
 *
 * "Production" is what the lockfile reaches from each workspace package's `dependencies` and
 * `optionalDependencies`, all the way down, for every platform. The lockfile holds no licences, so
 * they come from the installed packages. A package this machine didn't install (another platform's
 * binary) is checked by name, and by the licence the notices give it.
 * Limits: it believes each package's own `license` field, and it doesn't cover the statement
 * parser's Python packages, native iOS and Android libraries, fonts or art.
 *
 * Run: node e2e/sweeps/licences.mjs          fails on anything missing, wrong or not allowed
 *      node e2e/sweeps/licences.mjs --write  writes the list into THIRD-PARTY-NOTICES.md (asks the
 *                                            npm registry about packages that aren't installed)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROOT } from './user-text.mjs';

const NOTICES = 'THIRD-PARTY-NOTICES.md';
const POLICY = 'docs/engineering/licences.md';
const START = '<!-- npm packages: written by e2e/sweeps/licences.mjs -->';
const END = '<!-- end of npm packages -->';

const unquote = (s) => s.trim().replace(/^'(.*)'$/, '$1');

/** `importers` and `snapshots` of a pnpm v9 lockfile: just each entry's dependency maps. */
function sections(lockfile) {
  // pnpm keeps its own version in a first YAML document; the workspace's is the last.
  const lines = lockfile.split(/^---$/m).at(-1).split('\n');
  const out = { importers: {}, snapshots: {} };
  let section, entry, kind, name;
  for (const line of lines) {
    const [, indent, key, value] =
      /^( *)('[^']+'|[^\s:][^:]*(?::[^\s:][^:]*)*):(?: (.*))?$/.exec(line) ?? [];
    if (key === undefined) continue;
    const id = unquote(key);
    if (indent.length === 0) {
      section = out[id];
    } else if (!section) {
      continue;
    } else if (indent.length === 2) {
      entry = section[id] = {};
    } else if (indent.length === 4) {
      kind = id;
    } else if (/^(?:dependencies|optionalDependencies)$/.test(kind)) {
      if (indent.length === 6) {
        name = id;
        if (value) entry[name] = unquote(value);
      } else if (indent.length === 8 && id === 'version') {
        entry[name] = unquote(value);
      }
    }
  }
  return out;
}

/** The names and versions (`name@1.2.3`) production code can reach. */
export function production(lockfile) {
  const { importers, snapshots } = sections(lockfile);
  const seen = new Set();
  const visit = (deps) => {
    for (const [name, version] of Object.entries(deps ?? {})) {
      if (/^(?:link|workspace|file):/.test(version)) continue;
      // An alias resolves to another package, written out in full: `other@1.2.3`.
      const id = /^@?[^@(:]+@/.test(version) ? version : `${name}@${version}`;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!snapshots[id]) throw new Error(`${id} is not in the lockfile's snapshots`);
      visit(snapshots[id]);
    }
  };
  for (const deps of Object.values(importers)) visit(deps);
  return new Set([...seen].map((id) => id.replace(/\(.*$/, '')));
}

const nameOf = (id) => id.slice(0, id.lastIndexOf('@'));

/** A package.json's licence, in the old shapes too. */
export function licenceOf(pkg) {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license?.type) return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => l.type ?? l).join(' OR ');
  return 'UNKNOWN';
}

/** The first cell of each row under a heading, without its backticks. */
function firstCells(markdown, heading) {
  const body = markdown.split(new RegExp(`^## ${heading}$`, 'm'))[1]?.split(/^## /m)[0] ?? '';
  return [...body.matchAll(/^\| `([^`]+)` \|(.*)$/gm)].map((m) => [m[1], m[2]]);
}

/** The licences and the single packages docs/engineering/licences.md lets in. */
export function policy(markdown) {
  return {
    allowed: new Set(firstCells(markdown, 'Allowed').map(([l]) => l)),
    exceptions: new Map(
      firstCells(markdown, 'Exceptions').map(([name, rest]) => [name, /`([^`]+)`/.exec(rest)?.[1]]),
    ),
  };
}

/** The exception for a package, by name or by a `prefix*`; its key, or undefined. */
const exceptionFor = (name, exceptions) =>
  [...exceptions.keys()].find((k) =>
    k.endsWith('*') ? name.startsWith(k.slice(0, -1)) : k === name,
  );

/** An SPDX expression passes when one side of an OR does, and every side of an AND. */
export function isAllowed(expression, allowed) {
  const e = expression.trim().replace(/^\((.*)\)$/, '$1');
  if (/ OR /.test(e)) return e.split(' OR ').some((part) => isAllowed(part, allowed));
  if (/ AND /.test(e)) return e.split(' AND ').every((part) => isAllowed(part, allowed));
  return allowed.has(e);
}

/** `name → licence` from the notices' generated part. */
export function listed(notices) {
  const part = notices.split(START)[1]?.split(END)[0] ?? '';
  const out = new Map();
  for (const section of part.split(/^### /m).slice(1)) {
    const licence = section.split('\n')[0].replace(/ \(\d+\)$/, '');
    for (const m of section.matchAll(/`([^`]+)`/g)) {
      out.set(m[1], [...(out.get(m[1]) ?? []), licence]);
    }
  }
  return out;
}

/** `installed` maps `name@version` to a licence, for what this machine has. */
export function problems({ lockfile, notices, docs, installed }) {
  const out = [];
  const rules = policy(docs);
  if (rules.allowed.size === 0) out.push(`${POLICY}: no allowed licences found`);
  const notice = listed(notices);
  const wanted = new Map();
  for (const id of production(lockfile)) {
    const name = nameOf(id);
    const licences = wanted.get(name) ?? new Set();
    if (installed.has(id)) licences.add(installed.get(id));
    wanted.set(name, licences);
  }
  for (const [name, licences] of [...wanted].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const given = notice.get(name);
    if (!given) out.push(`${name}: not in ${NOTICES}`);
    for (const l of licences) {
      if (given && !given.includes(l)) out.push(`${name}: is ${l}, listed as ${given.join(', ')}`);
    }
    for (const l of new Set([...licences, ...(given ?? [])])) {
      const exception = rules.exceptions.get(exceptionFor(name, rules.exceptions));
      if (!isAllowed(l, rules.allowed) && exception !== l) {
        out.push(`${name}: ${l} is not allowed by ${POLICY}`);
      }
    }
  }
  for (const name of notice.keys()) {
    if (!wanted.has(name))
      out.push(`${name}: in ${NOTICES}, but no longer a production dependency`);
  }
  const used = new Set([...wanted.keys()].map((n) => exceptionFor(n, rules.exceptions)));
  for (const name of rules.exceptions.keys()) {
    if (!used.has(name)) out.push(`${name}: an exception in ${POLICY} that nothing needs`);
  }
  return out;
}

/** The generated part of the notices, from `name → licences`. */
export function render(licences) {
  const by = new Map();
  for (const [name, set] of licences) {
    for (const l of set) by.set(l, [...(by.get(l) ?? []), name]);
  }
  const groups = [...by].sort(([a, x], [b, y]) => y.length - x.length || (a < b ? -1 : 1));
  const text = groups.map(
    ([l, names]) =>
      `### ${l} (${names.length})\n\n${names
        .sort()
        .map((n) => `\`${n}\``)
        .join(', ')}`,
  );
  return `${START}\n\n${text.join('\n\n')}\n\n${END}`;
}

/** Every package pnpm put on this machine: `name@version → licence`. */
function installedLicences() {
  const store = join(ROOT, 'node_modules/.pnpm');
  if (!existsSync(store)) throw new Error('nothing is installed: run pnpm install');
  const out = new Map();
  const add = (dir) => {
    const file = join(dir, 'package.json');
    if (!existsSync(file)) return;
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    if (pkg.name && pkg.version) out.set(`${pkg.name}@${pkg.version}`, licenceOf(pkg));
  };
  for (const e of readdirSync(store)) {
    const modules = join(store, e, 'node_modules');
    if (!existsSync(modules)) continue;
    // Links are other packages; the real folder is this entry's own.
    for (const d of readdirSync(modules, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      if (!d.name.startsWith('@')) add(join(modules, d.name));
      else {
        for (const s of readdirSync(join(modules, d.name), { withFileTypes: true })) {
          if (s.isDirectory()) add(join(modules, d.name, s.name));
        }
      }
    }
  }
  return out;
}

async function fromRegistry(id) {
  const res = await fetch(
    `https://registry.npmjs.org/${nameOf(id)}/${id.slice(id.lastIndexOf('@') + 1)}`,
  );
  if (!res.ok) throw new Error(`${id}: the registry answered ${res.status}`);
  return licenceOf(await res.json());
}

async function main() {
  const read = (path) =>
    existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), 'utf8') : '';
  const lockfile = read('pnpm-lock.yaml');
  const installed = installedLicences();
  const ids = production(lockfile);
  if (process.argv.includes('--write')) {
    const licences = new Map();
    for (const id of ids) {
      const l = installed.get(id) ?? (await fromRegistry(id));
      licences.set(nameOf(id), (licences.get(nameOf(id)) ?? new Set()).add(l));
    }
    const old = read(NOTICES);
    const part = render(licences);
    writeFileSync(
      join(ROOT, NOTICES),
      old.includes(START)
        ? old.slice(0, old.indexOf(START)) + part + old.slice(old.indexOf(END) + END.length)
        : `${old.trimEnd()}\n\n## npm packages\n\n${part}\n`,
    );
  }
  const found = problems({ lockfile, notices: read(NOTICES), docs: read(POLICY), installed });
  for (const p of found) console.log(p);
  const absent = [...ids].filter((id) => !installed.has(id)).length;
  console.log(
    `licences: ${ids.size} production packages (${absent} not installed here), ${found.length} problems`,
  );
  process.exit(found.length ? 1 : 0);
}

if (import.meta.filename === process.argv[1]) await main();
