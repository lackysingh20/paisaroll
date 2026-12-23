/**
 * Every name in a Maestro config's `flowsOrder` must be a flow that the config's `flows:` globs
 * pick up. One that isn't ends the ordering, and the flows after it then run in any order, so a
 * flow that needs J1's signed-in user can run after one that signed out (iOS run 50311721640, J12;
 * Android run 50576280358, J16). Static: reads e2e/flows/config*.yaml and each flow's `name:`.
 *
 * It also finds starved waits. Maestro counts a wait's timeout from the last tap, launch or link, not
 * from the wait, so an optional step that finds nothing (about 7 s) is paid for by the wait after it:
 * J4's 10 s wait for Home had 2.3 s left (iOS run 51198346893). A `waitForAnimationToEnd` between
 * the two starts the count again. A subflow in common/ can't end with such a step either, since the
 * caller's next wait would pay.
 *
 * Run: node e2e/sweeps/flow-order.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { ROOT } from './user-text.mjs';

const FLOWS = join(ROOT, 'e2e/flows');

// The glob comes from the repo's own Maestro config, with every regex character escaped.
const globRe = (glob) =>
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`);

/** Problems with one config: `{ globs, order }` against `flows` (`{ path, name }`, path from e2e/flows). */
export function problems({ globs, order }, flows) {
  const res = globs.map(globRe);
  const out = [];
  for (const name of order) {
    const flow = flows.find((f) => f.name === name);
    if (!flow) out.push(`"${name}" is in flowsOrder, but no flow has that name`);
    else if (!res.some((re) => re.test(flow.path)))
      out.push(
        `"${name}" is in flowsOrder, but ${flow.path} is not picked up by flows: ${globs.join(', ')}`,
      );
  }
  return out;
}

/** The `flows:` globs and `flowsOrder` names of a config (the simple YAML these configs use). */
export function readConfig(text) {
  const globs = [];
  const order = [];
  let list = null;
  for (const line of text.split('\n')) {
    if (/^flows:/.test(line)) list = globs;
    else if (/^\s+flowsOrder:/.test(line)) list = order;
    else if (/^\S/.test(line) || /^\s+\w+:/.test(line)) list = null;
    const item = line.match(/^\s*-\s+(.+?)\s*$/);
    if (list && item) list.push(item[1].replace(/^'(.*)'$/, '$1'));
  }
  return { globs, order };
}

/** A flow's commands as `{ line, name, indent, body }`; `body` is the command's own text. */
function commands(yaml) {
  const lines = yaml.split('\n');
  const out = [];
  lines.forEach((text, i) => {
    const m = /^(\s*)- (\w+)(:.*)?$/.exec(text);
    if (!m || lines.slice(0, i).every((l) => l !== '---')) return;
    const indent = m[1].length;
    let end = i + 1;
    while (end < lines.length && (!lines[end].trim() || lines[end].search(/\S/) > indent)) end++;
    out.push({ line: i + 1, name: m[2], indent, end, body: lines.slice(i + 1, end) });
  });
  return out;
}

/** Whether a step can look for something in vain: it's optional, or a `when: visible` block. */
function mayFindNothing({ name, indent, body }) {
  const at = (n, re) => body.some((l) => l.search(/\S/) === indent + n && re.test(l));
  if (at(4, /^\s*optional: true/)) return true;
  if (name !== 'runFlow') return false;
  const when = body.findIndex((l) => l.search(/\S/) === indent + 4 && /^\s*when:/.test(l));
  return when !== -1 && /^\s*visible:/.test(body[when + 1] ?? '');
}

/**
 * Waits that an optional step just before them has used up, as `{ line, step }`: the line of the wait
 * and of the step. With `common`, also a step that ends the subflow (`line` null).
 */
export function starvedWaits(yaml, { common = false } = {}) {
  const out = [];
  const all = commands(yaml);
  for (const step of all.filter(mayFindNothing)) {
    const after = all.find((c) => c.line > step.end);
    const sibling = after && after.indent === step.indent ? after : null;
    if (sibling?.name === 'extendedWaitUntil') out.push({ line: sibling.line, step: step.line });
    else if (!after && common) out.push({ line: null, step: step.line });
  }
  return out;
}

function flowFiles() {
  const out = [];
  for (const dir of readdirSync(FLOWS)) {
    const p = join(FLOWS, dir);
    if (dir === 'common' || !statSync(p).isDirectory()) continue;
    for (const file of readdirSync(p).filter((f) => f.endsWith('.yaml'))) {
      const name = readFileSync(join(p, file), 'utf8').match(/^name:\s*(.+?)\s*$/m)?.[1];
      if (name) out.push({ path: `${dir}/${file}`, name });
    }
  }
  return out;
}

function main() {
  const flows = flowFiles();
  let failed = 0;
  const configs = readdirSync(FLOWS).filter((f) => /^config.*\.yaml$/.test(f));
  for (const file of configs) {
    const found = problems(readConfig(readFileSync(join(FLOWS, file), 'utf8')), flows);
    for (const p of found) console.log(`${file}: ${p}`);
    failed += found.length;
  }
  for (const dir of readdirSync(FLOWS).filter((d) => statSync(join(FLOWS, d)).isDirectory())) {
    for (const file of readdirSync(join(FLOWS, dir)).filter((f) => f.endsWith('.yaml'))) {
      const yaml = readFileSync(join(FLOWS, dir, file), 'utf8');
      for (const { line, step } of starvedWaits(yaml, { common: dir === 'common' })) {
        console.log(
          `${dir}/${file}:${line ?? step}: the step on line ${step} can use up ` +
            `${line ? 'this wait' : "the caller's next wait"}; put waitForAnimationToEnd after it`,
        );
        failed += 1;
      }
    }
  }
  console.log(`flow-order: ${configs.length} configs, ${failed} problems`);
  if (failed) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
