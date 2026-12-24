/**
 * docs/engineering/api.md must say what the two OpenAPI files say. Every route in one is in the
 * other, with the same method, sign-in, statuses and paging; every error code it names exists.
 *
 * Doc side: the tables under "App API routes" and "admin-api routes"; the area tables above them
 * (app routes only: the admin ones are in prose, partly shortened); the list of paged routes in
 * rule 9; and every `METHOD /path` in backticks anywhere.
 * Contract side: packages/contracts/openapi/openapi.json and admin-openapi.json, which a contracts
 * test keeps the same as the code.
 * Limits: an OpenAPI file has no codes per route, so a code is checked against ErrorCode and the
 * route's statuses only. The api's integration run checks the codes really sent
 * (apps/api/test/support/declared-errors.ts). It can't see a staff role or a wrong description.
 *
 * Run: node e2e/sweeps/api-doc.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROOT } from './user-text.mjs';

const DOC = 'docs/engineering/api.md';
const SPECS = ['openapi.json', 'admin-openapi.json'].map((f) => `packages/contracts/openapi/${f}`);
const METHODS = 'GET|POST|PUT|PATCH|DELETE';
const PAGED = /The ones that do: ([^\n]*)/;

/** "GET /coins" to its operation, for every route of an OpenAPI file. */
function operations(spec) {
  return new Map(
    Object.entries(spec.paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, op]) => [`${method.toUpperCase()} ${path}`, op]),
    ),
  );
}

/** The text under a heading, to the next heading of any level. */
function section(doc, heading) {
  const lines = doc.split('\n');
  const start = lines.findIndex((l) => /^#+ /.test(l) && l.replace(/^#+ /, '') === heading);
  if (start < 0) return undefined;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^#+ /.test(l));
  return rest.slice(0, end < 0 ? undefined : end).join('\n');
}

/**
 * The routes in backticks: `GET /goals`, `GET/POST /goals`, `GET /entries?cursor=`. With `bare`, a
 * path on its own takes the method before it, as in "`GET /insights/summary`, `/insights/today`".
 */
function named(text, bare = false) {
  const pattern = new RegExp(
    `\`(?:((?:${METHODS})(?:/(?:${METHODS}))*) )?(/[^\`\\s?…]+)[^\`]*\``,
    'g',
  );
  let last;
  return [...text.matchAll(pattern)].flatMap(([, methods, path]) => {
    if (methods) last = methods;
    const use = methods ?? (bare ? last : undefined);
    return use ? use.split('/').map((m) => `${m} ${path}`) : [];
  });
}

function table(text) {
  return text
    .split('\n')
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length === 7 && named(cells[1]).length === 1)
    .map(([, route, signIn, success, errors, codes]) => ({
      route: named(route)[0],
      signIn,
      statuses: [...`${success} ${errors}`.matchAll(/\d{3}/g)].map(String),
      codes,
    }));
}

function checkTable(name, text, routes, errorCodes) {
  if (text === undefined) return [`no "${name}" table`];
  const found = [];
  const seen = new Set();
  for (const { route, signIn, statuses, codes } of table(text)) {
    const op = routes.get(route);
    if (seen.has(route)) found.push(`${route}: twice in "${name}"`);
    else if (!op) found.push(`${route}: in "${name}", not in the OpenAPI file`);
    if (seen.has(route) || !op) continue;
    seen.add(route);
    // A webhook's shared secret isn't a sign-in the OpenAPI file knows.
    const open = /^(?:Public|Shared secret)/.test(signIn);
    if (open === Boolean(op.security?.length))
      found.push(
        `${route}: sign-in is "${signIn}", but the OpenAPI file asks for ${open ? 'one' : 'none'}`,
      );
    const declared = Object.keys(op.responses);
    if (statuses.join() !== declared.join())
      found.push(
        `${route}: statuses are ${statuses.join(', ')}, the OpenAPI file has ${declared.join(', ')}`,
      );
    // "404 `not_found`, `quiz_not_taken`" names codes; "401 only when `purpose` is …" doesn't.
    for (const part of codes.split(';').map((c) => c.trim())) {
      const status = /^(\d{3}) `/.exec(part)?.[1];
      if (!status) continue;
      if (!declared.includes(status))
        found.push(`${route}: a code under ${status}, which it doesn’t send`);
      for (const [, code] of part.matchAll(/`([a-z_\d]+)`/g))
        if (!errorCodes.has(code)) found.push(`${route}: "${code}" is not in ErrorCode`);
    }
  }
  for (const route of routes.keys()) if (!seen.has(route)) found.push(`${route}: not in "${name}"`);
  return found;
}

function checkAreas(doc, routes) {
  const areas = doc
    .split('\n')
    .filter((l) => /^## App API /.test(l))
    .map((l) => section(doc, l.slice(3)))
    .flatMap((text) => text.split('\n').filter((l) => l.startsWith('|')));
  const listed = new Set(areas.flatMap((row) => named(row, true)));
  return [
    ...[...listed]
      .filter((r) => !routes.has(r))
      .map((r) => `${r}: in the area tables, not in the OpenAPI file`),
    ...[...routes.keys()].filter((r) => !listed.has(r)).map((r) => `${r}: not in the area tables`),
  ];
}

function checkPaging(doc, routes) {
  const line = PAGED.exec(doc)?.[1];
  if (!line) return ['no list of paged routes'];
  const listed = new Set(named(line));
  const paged = [...routes]
    .filter(([, op]) => op.parameters?.some((p) => p.in === 'query' && p.name === 'cursor'))
    .map(([route]) => route);
  return [
    ...[...listed]
      .filter((r) => routes.has(r) && !paged.includes(r))
      .map((r) => `${r}: listed as paged, but it takes no cursor`),
    ...paged
      .filter((r) => !listed.has(r))
      .map((r) => `${r}: takes a cursor, but isn’t listed as paged`),
  ];
}

/** Everything the doc and the two OpenAPI files say differently. */
export function problems(doc, appSpec, adminSpec) {
  const app = operations(appSpec);
  const admin = operations(adminSpec);
  const all = new Map([...app, ...admin]);
  const errorCodes = new Set(appSpec.components.schemas.ErrorCode.enum);
  return [
    ...checkTable('App API routes', section(doc, 'App API routes'), app, errorCodes),
    ...checkTable('admin-api routes', section(doc, 'admin-api routes'), admin, errorCodes),
    ...checkAreas(doc, app),
    ...checkPaging(doc, all),
    ...[...new Set(named(doc))]
      .filter((r) => !all.has(r))
      .map((r) => `${r}: named in the doc, not in the OpenAPI files`),
  ];
}

function main() {
  const read = (path) => readFileSync(join(ROOT, path), 'utf8');
  const specs = SPECS.map((path) => JSON.parse(read(path)));
  const found = problems(read(DOC), ...specs);
  for (const f of found) console.log(f);
  const count = specs.reduce((n, spec) => n + operations(spec).size, 0);
  console.log(`api-doc: ${count} routes, ${found.length} problems`);
  if (found.length > 0) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
