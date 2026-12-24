/**
 * What a failed Maestro run saw, printed so the job log alone explains it: the failed step and its
 * error, the ids and words on screen at that step, and the picture of it, as base64. Maestro (2.14.0)
 * records all three itself, at the moment of the failure; `commands.json` says which capture belongs to
 * the failed step, so the ones optional steps leave (a card that wasn't there) stay out.
 *
 *   node e2e/fixtures/failed-flow.mjs <name> <--test-output-dir> [picture taken after the run]
 *
 * The picture taken after is used only when Maestro kept none, for example when its driver died. To see
 * a picture, copy its base64 lines without the log's times and run `base64 -d > screen.png`. Synthetic
 * data only, as in the rest of the nightly's log.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const MAX_ROWS = 120;
/** GitHub cuts nothing, but a line per 2,000 characters keeps the log readable. */
const LINE = 2000;

/** Each flow's own folder: the one that holds `logs/maestro.log`. */
function runs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((p) => p.endsWith(join('logs', 'maestro.log')))
    .map((p) => dirname(dirname(join(dir, p))));
}

const group = (title, lines) => [`::group::${title}`, ...lines, '::endgroup::'];

/** Every element with an id or words: `id | text | label | bounds | enabled`. */
function rows(node) {
  const a = node.attributes ?? {};
  const [id, text, label] = [a['resource-id'], a.text, a.accessibilityText].map((v) => v ?? '');
  const own =
    id || text || label
      ? [[id, text, label, a.bounds ?? '', a.enabled === undefined ? '' : `enabled=${a.enabled}`]]
      : [];
  return [...own.map((r) => r.join(' | ')), ...(node.children ?? []).flatMap(rows)];
}

function picture(title, file) {
  const lines = readFileSync(file)
    .toString('base64')
    .match(new RegExp(`.{1,${LINE}}`, 'g'));
  return lines ? group(`${title}: picture (PNG, base64)`, lines) : [];
}

function ofRun(run, after) {
  const flow = basename(run);
  const file = join(run, 'commands.json');
  const commands = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  const failed = commands.filter((c) => c.metadata?.status === 'FAILED');
  // A subflow's failure is also its caller's `runFlow`, with the same error and no hierarchy.
  const step =
    failed.find((c) => c.metadata.artifacts?.some((x) => x.type === 'SCREEN_HIERARCHY')) ??
    failed.at(-1);
  const capture = (type) => {
    const path = step?.metadata.artifacts?.find((x) => x.type === type)?.path;
    return path && existsSync(join(run, path)) ? join(run, path) : null;
  };
  const out = [
    step
      ? `${flow}: ${step.metadata.error?.message ?? 'failed, with no message'}`
      : `${flow}: no step was recorded as failed`,
  ];
  const hierarchy = capture('SCREEN_HIERARCHY');
  if (hierarchy) {
    const seen = rows(JSON.parse(readFileSync(hierarchy, 'utf8')));
    out.push(...group(`${flow}: on screen at ${basename(hierarchy)}`, seen.slice(0, MAX_ROWS)));
  } else {
    const errors = readFileSync(join(run, 'logs/maestro.log'), 'utf8')
      .split('\n')
      .filter((l) => /ERROR|Exception/.test(l));
    out.push(...group(`${flow}: errors in Maestro's log`, errors.slice(-15)));
  }
  const shot = capture('SCREENSHOT') ?? (after && existsSync(after) ? after : null);
  if (shot) out.push(...picture(flow, shot));
  return out;
}

/** The report for one `maestro test` run that failed. */
export function report(name, dir, after) {
  const all = runs(dir);
  const out = all.length
    ? all.flatMap((run) => ofRun(run, after))
    : [
        `${name}: Maestro left no output`,
        ...(after && existsSync(after) ? picture(name, after) : []),
      ];
  return [`--- failed: ${name}`, ...out].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [name, dir, after] = process.argv.slice(2);
  if (!name || !dir) throw new Error('Pass <name> <output folder> [picture]');
  console.log(report(name, dir, after));
}
