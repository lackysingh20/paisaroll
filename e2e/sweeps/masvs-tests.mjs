/**
 * Keeps docs/qa/masvs-l1-checklist.md and the tests in step: every Done control names a test, every
 * test a control names is one real file, and the table of tests (§2.9) names the same controls as
 * the rows do. Runs in CI through its own test.
 *   node e2e/sweeps/masvs-tests.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const TEST = /`([^`\s]+\.test\.\w+|[^`\s]*sweeps\/[^`\s]+\.mjs)`/g;

/** What is wrong with the checklist, given every file in the repo. */
export function problems(markdown, files) {
  const out = [];
  const byTest = new Map();
  const table = new Map();
  const real = (name, where) => {
    const found = files.filter((f) => f === name || f.endsWith(`/${name}`));
    if (found.length === 1) return found[0];
    out.push(`${where} names ${name}, which is ${found.length} files`);
  };
  for (const line of markdown.split('\n')) {
    const row = line.match(/^\| \*\*MASVS-([A-Z]+-\d)\*\* [^|]*\| ([^|]+) \|/);
    if (row) {
      const [, control, status] = row;
      const names = [...line.matchAll(TEST)].map((m) => m[1]);
      if (status === 'Done' && names.length === 0) out.push(`${control} is Done and names no test`);
      for (const name of new Set(names)) {
        const file = real(name, control);
        if (file) byTest.set(file, (byTest.get(file) ?? new Set()).add(control));
      }
    }
    const entry = line.match(/^\| `([^`]+)`\s*\| ((?:[A-Z]+-\d(?:, )?)+)\s*\|$/);
    if (entry) table.set(entry[1], entry[2].trim());
  }
  for (const file of new Set([...byTest.keys(), ...table.keys()])) {
    const want = [...(byTest.get(file) ?? [])].sort().join(', ') || 'no control';
    const have = table.get(file) ?? 'nothing';
    if (want !== have) out.push(`§2.9 gives ${file} ${have}; the rows give it ${want}`);
  }
  return { problems: out, byTest };
}

export function check() {
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n');
  return problems(readFileSync(`${root}docs/qa/masvs-l1-checklist.md`, 'utf8'), files);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { problems: found, byTest } = check();
  for (const problem of found) console.warn(problem);
  console.warn(`masvs-tests: ${byTest.size} tests, ${found.length} problems`);
  process.exitCode = found.length > 0 ? 1 : 0;
}
