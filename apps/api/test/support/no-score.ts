import { appendFileSync, readFileSync } from 'node:fs';
import type { TestProject } from 'vitest/node';

/**
 * Product rule 1 on real responses: "The API never returns the score." Both harnesses pass every
 * response of the integration run through `watchResponses`, whichever test asked for it, and the
 * run's teardown fails if any route in the two OpenAPI documents never answered 2xx, so a new route
 * can't go unchecked. The document side is test/unit/no-score-responses.test.ts.
 */

/** A property with one of these names says how far, how much or how ranked, in the engine's terms. */
export const SCORE_NAME =
  /score|weight|threshold|rank|plank|points|anchors|components|(?:to|till|until|for)_?next/i;
/** The money level is a name. A number under one of these names is a level number. */
export const NUMERIC_LEVEL = /level|tier|percentile|rating|grade(?!d)/i;
/** "12/20", "12 of 20", "40 points", "level 3": a score written out in words. */
const SCORE_TEXT =
  /\b\d+(?:\.\d+)?\s*(?:\/|of)\s*20\b|\b\d+\s*points?\b|\b(?:level|rank)[\s_-]*\d/i;

/**
 * Everything score-like in a body. Amounts, shares and counts are whole numbers everywhere (paise,
 * basis points, tenths), so a number with a fraction is an engine value that got out.
 */
export function scoreLike(value: unknown, path = '$', name = ''): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => scoreLike(v, `${path}[${i}]`, name));
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) return [`${path}: ${value} is not a whole number`];
    return NUMERIC_LEVEL.test(name) ? [`${path}: ${value} is a level number`] : [];
  }
  if (typeof value === 'string') return SCORE_TEXT.test(value) ? [`${path}: "${value}"`] : [];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => [
    ...(SCORE_NAME.test(k) || k === 'level' ? [`${path}.${k}`] : []),
    ...scoreLike(v, `${path}.${k}`, k),
  ]);
}

type Doc = 'openapi.json' | 'admin-openapi.json';
const DOCS: readonly Doc[] = ['openapi.json', 'admin-openapi.json'];

function routes(doc: Doc) {
  const url = new URL(`../../../../packages/contracts/openapi/${doc}`, import.meta.url);
  const { paths } = JSON.parse(readFileSync(url, 'utf8')) as {
    paths: Record<string, Record<string, unknown>>;
  };
  return Object.entries(paths).flatMap(([path, item]) =>
    Object.keys(item).map((m) => ({
      key: `${doc} ${m.toUpperCase()} ${path}`,
      method: m.toUpperCase(),
      path: new RegExp(`^${path.replace(/\{[^}]+\}/g, '[^/]+')}$`),
      // "/goals/{id}" also matches a fixed path of the same shape: the most fixed one wins.
      params: path.split('{').length,
    })),
  );
}

interface App {
  request: (path: string, init?: RequestInit) => Response | Promise<Response>;
}

/** Checks every JSON response `app` gives, and notes the routes that answered 2xx in `log`. */
export function watchResponses(app: App, doc: Doc, log: string) {
  const known = routes(doc).toSorted((a, b) => a.params - b.params);
  const noted = new Set<string>();
  const real = app.request.bind(app);
  app.request = async (path, init) => {
    const res = await real(path, init);
    const method = (init?.method ?? 'GET').toUpperCase();
    const route = known.find((r) => r.method === method && r.path.test(path.split('?')[0]!));
    if (/json/.test(res.headers.get('content-type') ?? '')) {
      const found = scoreLike(await res.clone().json());
      if (found.length > 0)
        throw new Error(`product rule 1: ${method} ${path} answered\n${found.join('\n')}`);
    }
    if (route && res.ok && !noted.has(route.key)) {
      noted.add(route.key);
      appendFileSync(log, `${route.key}\n`);
    }
    return res;
  };
}

/** After a run of every integration file: each route must have been seen answering 2xx. */
export async function checkEveryRouteSeen(project: TestProject, log: string) {
  if (project.vitest.config.testNamePattern) return; // `-t`: some tests only
  const { testFiles } = await project.globTestFiles();
  const ran = new Set(
    project.vitest.state.getFiles().map((f) => (f.mode === 'run' ? f.filepath : null)),
  );
  if (!testFiles.every((f) => ran.has(f))) return; // some files only, or one shard: nothing to say
  const seen = new Set(readFileSync(log, 'utf8').split('\n'));
  const missing = DOCS.flatMap(routes).filter((r) => !seen.has(r.key));
  if (missing.length > 0)
    throw new Error(
      `product rule 1: no test sees a success response from\n${missing.map((r) => r.key).join('\n')}`,
    );
}
