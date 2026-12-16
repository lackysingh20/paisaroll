/**
 * Every source of user-facing text, read as string literals (and JSX text) with file and line.
 * Shared by the sweeps in this folder. Static only: text built at run time is covered by each
 * screen's own tests.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(fileURLToPath(import.meta.url), '../../..');

/** `push` sources also get push-only checks (no rupee amounts). */
export const SOURCES = [
  { dir: 'apps/mobile/src', match: /\/strings\/[a-z-]+\.ts$/, kind: 'app' },
  { dir: 'apps/mobile/src/features/reveal/model', match: /copy\.ts$/, kind: 'app' },
  { dir: 'apps/mobile/src', match: /\.tsx$/, kind: 'app', exclude: /\.test\.tsx$|\/testing\// },
  { dir: 'packages/engine/src/assessment', match: /config\.ts$/, kind: 'app' },
  { dir: 'apps/api/src/modules/notifications', match: /catalogue\.ts$/, kind: 'push' },
  { dir: 'apps/api/src/modules/auth', match: /otp-sender\.ts$/, kind: 'push' },
];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/** Drops `//` and block comments, keeping line numbers. */
export function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, (m, pre) => pre + ' '.repeat(m.length - pre.length));
}

/** String literals with their line: '…', "…", `…`, and JSX text. */
export function literals(src) {
  const found = [];
  const re = /(['"`])((?:\\.|(?!\1)[^\\])*)\1|>([^<>{}]*[A-Za-z][^<>{}]*)</g;
  let m;
  while ((m = re.exec(src))) {
    const text = (m[2] ?? m[3] ?? '').trim();
    if (!text) continue;
    found.push({ text, line: src.slice(0, m.index).split('\n').length });
  }
  return found;
}

/** Looks like code (an import path, a key, a test ID), not a sentence. */
export const isCodeLike = (text) =>
  /^[@./]/.test(text) || (/^[\w.-]+$/.test(text) && !/^[A-Z]/.test(text));

/** Every literal in every source: `{ rel, line, text, kind }`, plus the file count. */
export function userText() {
  const items = [];
  let files = 0;
  for (const s of SOURCES) {
    for (const file of walk(join(ROOT, s.dir))) {
      const rel = relative(ROOT, file);
      if (!s.match.test(rel) || (s.exclude && s.exclude.test(rel))) continue;
      files += 1;
      for (const l of literals(stripComments(readFileSync(file, 'utf8'))))
        items.push({ ...l, rel, kind: s.kind });
    }
  }
  return { items, files };
}

/** Prints findings, a summary line, and exits 1 if there are any. */
export function report(name, findings, files, checked) {
  for (const f of findings)
    process.stdout.write(`${f.rel}:${f.line}  [${f.rule}]  ${JSON.stringify(f.text)}\n`);
  process.stdout.write(
    `\n${name}: ${files} files, ${checked} strings checked, ${findings.length} findings\n`,
  );
  process.exit(findings.length ? 1 : 0);
}
