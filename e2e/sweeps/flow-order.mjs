/**
 * Every name in a Maestro config's `flowsOrder` must be a flow that the config's `flows:` globs
 * pick up. One that isn't ends the ordering, and the flows after it then run in any order, so a
 * flow that needs J1's signed-in user can run after one that signed out (iOS run 50311721640, J12;
 * Android run 50576280358, J16). Static: reads e2e/flows/config*.yaml and each flow's `name:`.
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
  console.log(`flow-order: ${configs.length} configs, ${failed} problems`);
  if (failed) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
