/**
 * Every environment variable an app reads must have a row in docs/infra/environments.md with its
 * meaning and default, and every row must name a variable something still reads.
 *
 * Code side: the source files under apps/, tests left out. In JavaScript and TypeScript, `env.NAME`,
 * `env['NAME']`, a destructured `process.env`, and the ALL_CAPS object keys of a file that takes a
 * `NodeJS.ProcessEnv` (the api's zod schemas). In Python, `os.environ` and `os.getenv` with a
 * literal name, and calls of a helper that reads `os.environ` with the name it is given.
 * Doc side: the first cell of every row in a table whose first column is "Variable".
 * Limits: it can't see a name built at run time, a variable only a Dockerfile, a workflow or
 * Compose uses, or whether the documented default is the real one.
 *
 * Run: node e2e/sweeps/env-docs.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { ROOT } from './user-text.mjs';

const DOC = 'docs/infra/environments.md';
const SKIP_DIRS = new Set(['node_modules', 'dist', 'test', 'tests', '__tests__', '__mocks__']);
const SOURCE = /\.(?:[cm]?[jt]s|[jt]sx|py)$/;
const TEST = /\.test\.|(?:^|\/)jest\./;
const NAME = '[A-Z][A-Z0-9_]*';

const matches = (source, pattern) => [...source.matchAll(pattern)].map((m) => m[1]);

function readsInPython(source) {
  const code = source.replace(/(^|\s)#.*$/gm, '$1');
  const helpers = code
    .split(/^(?=\S)/m)
    .filter((block) => /^def \w+\(/.test(block) && /os\.environ|os\.getenv/.test(block))
    .map((block) => /^def (\w+)/.exec(block)[1]);
  const call = ['os\\.environ\\.get', 'os\\.getenv', ...helpers.map((h) => `\\b${h}`)].join('|');
  return [
    ...matches(code, new RegExp(`(?:${call})\\(\\s*["'](${NAME})["']`, 'g')),
    ...matches(code, new RegExp(`os\\.environ\\[["'](${NAME})["']\\]`, 'g')),
  ];
}

function readsInScript(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const found = [
    ...matches(code, new RegExp(`\\benv\\.(${NAME})\\b`, 'g')),
    ...matches(code, new RegExp(`\\benv\\[["'](${NAME})["']\\]`, 'g')),
  ];
  for (const inner of matches(code, /\{([^{}]*)\}\s*=\s*process\.env\b(?!\.)/g)) {
    found.push(...matches(inner, new RegExp(`(?:^|,)\\s*(${NAME})\\b`, 'g')));
  }
  if (/NodeJS\.ProcessEnv/.test(code)) {
    found.push(...matches(code, new RegExp(`(?:^|[{,])\\s*(${NAME}):`, 'gm')));
  }
  return found;
}

/** The names of the environment variables one source file reads. */
export function reads(path, source) {
  return new Set(path.endsWith('.py') ? readsInPython(source) : readsInScript(source));
}

/** One item per variable named in a "Variable" table: `{ name, line, meaning, defaultValue }`. */
export function documented(markdown) {
  const out = [];
  let header = null;
  markdown.split('\n').forEach((text, i) => {
    if (!text.startsWith('|')) {
      header = null;
      return;
    }
    const cells = text.split('|').slice(1, -1);
    const plain = cells.map((c) => c.trim());
    if (!header) {
      header = plain;
      return;
    }
    if (header[0] !== 'Variable' || /^[-: ]+$/.test(plain.join(''))) return;
    for (const name of matches(plain[0], new RegExp(`\`(${NAME})\``, 'g'))) {
      out.push({
        name,
        line: i + 1,
        meaning: plain[header.indexOf('Meaning')] ?? '',
        defaultValue: plain[header.indexOf('Default')] ?? '',
      });
    }
  });
  return out;
}

/** `read` maps each variable to the files that read it. */
export function problems(read, markdown) {
  const rows = documented(markdown);
  const firstLine = new Map();
  const out = [];
  for (const { name, line, meaning, defaultValue } of rows) {
    if (firstLine.has(name)) {
      out.push(`${name}: documented twice, on lines ${firstLine.get(name)} and ${line}`);
      continue;
    }
    firstLine.set(name, line);
    if (!meaning) out.push(`${name}: no meaning on line ${line}`);
    if (!defaultValue) out.push(`${name}: no default on line ${line}`);
    if (!read.has(name)) out.push(`${name}: documented on line ${line}, read by nothing`);
  }
  const missing = [...read]
    .filter(([name]) => !firstLine.has(name))
    .map(([name, files]) => `${name}: read in ${files.join(', ')}, not documented`);
  return [...missing, ...out];
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) {
      return SKIP_DIRS.has(e.name) || e.name.startsWith('.') ? [] : sourceFiles(path);
    }
    return SOURCE.test(path) && !TEST.test(path) ? [path] : [];
  });
}

function main() {
  const files = sourceFiles(join(ROOT, 'apps'));
  const read = new Map();
  for (const file of files) {
    const path = relative(ROOT, file);
    for (const name of reads(path, readFileSync(file, 'utf8'))) {
      read.set(name, [...(read.get(name) ?? []), path]);
    }
  }
  const found = problems(read, readFileSync(join(ROOT, DOC), 'utf8'));
  for (const f of found) console.log(f);
  console.log(`env-docs: ${files.length} files, ${read.size} variables, ${found.length} problems`);
  if (found.length > 0) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
