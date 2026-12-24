/**
 * Can the iOS nightly afford each flow's own limits? A flow that waits to the end of every one of
 * its limits still passes, but takes far longer than usual. This adds up those limits (explicit
 * timeouts, Maestro's own where a step gives none, subflows and repeats included), and fails when
 * one flow alone could use more than the job has left: `timeout-minutes` in e2e-nightly-ios.yml,
 * less the last nightly's time.
 *
 * The last nightly's times are in ios-run-times.json. After a nightly:
 *   gh run view <run> --log > run.log
 *   node e2e/sweeps/run-time.mjs --save run.log <run> <the job's minutes>
 *
 * Limits: a flow with no time yet counts as the middle one; a tap or an assertion with no timeout
 * is left out, as is any time a script takes. Report only: not in CI.
 *
 * Run: node e2e/sweeps/run-time.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROOT } from './user-text.mjs';

const FLOWS = join(ROOT, 'e2e/flows');
const TIMES = join(ROOT, 'e2e/sweeps/ios-run-times.json');
const WORKFLOW = '.github/workflows/e2e-nightly-ios.yml';
/** Maestro 2.14.0's limits, in ms, for a step that gives none. */
const DEFAULTS = {
  scrollUntilVisible: 20_000,
  waitForAnimationToEnd: 15_000,
  extendedWaitUntil: 0,
};

/** Seconds by flow name, from the log of a nightly. A flow that ran twice (light, dark) adds up. */
export function times(log) {
  const out = {};
  for (const m of log.matchAll(/\[(?:Passed|Failed)\] (.+?) \((?:(\d+)m ?)?(?:(\d+)s)?\)/g)) {
    out[m[1]] = (out[m[1]] ?? 0) + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  }
  return out;
}

const indentOf = (line) => line.search(/\S/);

/** The commands at the top level of `lines`, as `{ name, value, body }`. */
function commands(lines) {
  const out = [];
  const used = lines.filter((l) => l.trim() && !l.trim().startsWith('#'));
  const top = used.length ? indentOf(used[0]) : 0;
  for (const line of used) {
    const m = indentOf(line) === top && /^\s*- (\w+)(?::\s*(.*))?$/.exec(line);
    if (m) out.push({ name: m[1], value: m[2] ?? '', body: [] });
    else out.at(-1)?.body.push(line);
  }
  return out;
}

/** The value of `key` directly under a command, and the lines nested in it. */
function under(body, key) {
  const top = Math.min(...body.map(indentOf));
  const at = body.findIndex((l) => indentOf(l) === top && l.trim().startsWith(`${key}:`));
  if (at < 0) return null;
  let end = at + 1;
  while (end < body.length && indentOf(body[end]) > top) end += 1;
  return { value: body[at].split(':').slice(1).join(':').trim(), lines: body.slice(at + 1, end) };
}

function limitOf(lines, read) {
  let ms = 0;
  for (const { name, value, body } of commands(lines)) {
    if (name in DEFAULTS) ms += Number(under(body, 'timeout')?.value ?? DEFAULTS[name]);
    if (name !== 'runFlow' && name !== 'repeat') continue;
    if (/platform:\s*Android/i.test((under(body, 'when')?.lines ?? []).join('\n'))) continue;
    const file = value || under(body, 'file')?.value;
    const inner = file
      ? longest(read(file), read) * 1000
      : limitOf(under(body, 'commands')?.lines ?? [], read);
    ms += inner * Number((name === 'repeat' && under(body, 'times')?.value) || 1);
  }
  return ms;
}

/** Seconds a flow takes if every step uses all of its limit. `read` gives a subflow's text. */
export function longest(yaml, read) {
  return limitOf(yaml.slice(yaml.indexOf('\n---') + 4).split('\n'), read) / 1000;
}

/** What the job has left after a usual run, and the flows whose limits could use more than that. */
export function budget({ limitSeconds, last, flows }) {
  const known = flows.map((f) => last.flows[f.name]).filter((t) => t !== undefined);
  const middle = known.toSorted((a, b) => a - b)[Math.floor((known.length - 1) / 2)] ?? 0;
  const untimed = flows.filter((f) => last.flows[f.name] === undefined).map((f) => f.name);
  const usual = known.reduce((a, b) => a + b, 0) + untimed.length * middle;
  const spare = limitSeconds - last.otherSeconds - usual;
  const all = flows.map((f) => {
    const time = last.flows[f.name] ?? middle;
    return { ...f, time, extra: f.longest - time };
  });
  return { spare, untimed, all, over: all.filter((f) => f.extra > spare) };
}

/** The flows the iOS nightly runs. */
function iosFlows() {
  const read = (from) => (file) => readFileSync(join(dirname(from), file), 'utf8');
  /** A subflow's own subflows are beside it, in common/. */
  const chain = (path) => (file) =>
    read(file.startsWith('../') || !path.includes('/common/') ? path : join(FLOWS, 'common/x'))(
      file.startsWith('../') ? file : join('../common', file),
    );
  return readdirSync(FLOWS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'common')
    .flatMap((d) => readdirSync(join(FLOWS, d.name)).map((f) => join(FLOWS, d.name, f)))
    .filter((path) => path.endsWith('.yaml'))
    .map((path) => ({ path, yaml: readFileSync(path, 'utf8') }))
    .filter(({ yaml }) => !/^\s+- (?:android-only|clock)$/m.test(yaml))
    .map(({ path, yaml }) => ({
      name: /^name:\s*(.+)$/m.exec(yaml)[1],
      longest: longest(yaml, chain(path)) * (/^\s+- screens$/m.test(yaml) ? 2 : 1),
    }));
}

const minutes = (s) => (s / 60).toFixed(1);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--save') {
    const [log, run, jobMinutes] = process.argv.slice(3);
    const flows = times(readFileSync(log, 'utf8'));
    const spent = Object.values(flows).reduce((a, b) => a + b, 0);
    const saved = { run, otherSeconds: Math.round(jobMinutes * 60 - spent), flows };
    writeFileSync(TIMES, `${JSON.stringify(saved, null, 2)}\n`);
  }
  const last = JSON.parse(readFileSync(TIMES, 'utf8'));
  const workflow = readFileSync(join(ROOT, WORKFLOW), 'utf8');
  const limitSeconds = Number(/timeout-minutes: (\d+)/.exec(workflow)[1]) * 60;
  const { spare, untimed, all, over } = budget({ limitSeconds, last, flows: iosFlows() });
  console.log(`Last nightly ${last.run}. Longest limits against the usual time, in minutes:`);
  for (const f of all.toSorted((a, b) => b.extra - a.extra).slice(0, 10))
    console.log(
      `  ${minutes(f.longest).padStart(5)}  usual ${minutes(f.time).padStart(4)}  ${f.name}`,
    );
  for (const f of over)
    console.log(`OVER  ${f.name}: could take ${minutes(f.extra)} more than usual`);
  console.log(
    `run-time: ${all.length} flows (${untimed.length} with no time yet), ${minutes(spare)} of ` +
      `${limitSeconds / 60} minutes to spare, ${over.length} flows over`,
  );
  process.exitCode = over.length > 0 ? 1 : 0;
}
