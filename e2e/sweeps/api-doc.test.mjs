import assert from 'node:assert/strict';
import test from 'node:test';

import { problems } from './api-doc.mjs';

const responses = (...statuses) => Object.fromEntries(statuses.map((s) => [s, {}]));
const signedIn = { security: [{ bearerAuth: [] }] };
const paged = { parameters: [{ in: 'query', name: 'cursor' }] };
const app = () => ({
  paths: {
    '/health': { get: { responses: responses(200) } },
    '/coins': { get: { ...signedIn, responses: responses(200, 401) } },
    '/entries': {
      get: { ...signedIn, ...paged, responses: responses(200, 401, 410) },
      post: { ...signedIn, responses: responses(200, 401) },
    },
  },
  components: { schemas: { ErrorCode: { enum: ['cursor_expired', 'not_found'] } } },
});
const admin = () => ({
  paths: { '/admin/me': { get: { security: [{ iap: [] }], responses: responses(200, 401) } } },
});

const DOC = `
9. **Lists page by cursor.** The ones that do: \`GET /entries\`.

## App API (v0, platform)

| Area | Routes |
|---|---|
| Platform | \`GET /health\` (plain), \`GET /coins\`, \`GET/POST /entries?cursor=\` |

## Every route: sign-in, statuses and codes

### App API routes

| Route | Sign-in | Success | Error statuses | Codes of its own |
|---|---|---|---|---|
| \`GET /health\` | Public | 200 | — | — |
| \`GET /coins\` | Bearer | 200 | 401 | — |
| \`GET /entries\` | Bearer | 200 | 401, 410 | 410 \`cursor_expired\` |
| \`POST /entries\` | Bearer | 200 | 401 | — |

### admin-api routes

| Route | Sign-in | Success | Error statuses | Codes of its own |
|---|---|---|---|---|
| \`GET /admin/me\` | Viewer | 200 | 401 | — |
`;
const found = (from, to, spec = app()) => {
  assert.ok(DOC.includes(from), from);
  return problems(DOC.replace(from, to), spec, admin());
};

test('a doc that says what the OpenAPI files say has no problems', () => {
  assert.deepEqual(problems(DOC, app(), admin()), []);
});

test('a route in the OpenAPI file and not in the tables', () => {
  const spec = app();
  spec.paths['/badges'] = { get: { ...signedIn, responses: responses(200, 401) } };
  assert.deepEqual(problems(DOC, spec, admin()), [
    'GET /badges: not in "App API routes"',
    'GET /badges: not in the area tables',
  ]);
});

test('a route in the doc and not in the OpenAPI file, wherever it is named', () => {
  assert.deepEqual(found('| `GET /coins` | Bearer |', '| `GET /coin` | Bearer |'), [
    'GET /coin: in "App API routes", not in the OpenAPI file',
    'GET /coins: not in "App API routes"',
    'GET /coin: named in the doc, not in the OpenAPI files',
  ]);
  assert.deepEqual(found('(plain)', '(plain, as `GET /healthz`)'), [
    'GET /healthz: in the area tables, not in the OpenAPI file',
    'GET /healthz: named in the doc, not in the OpenAPI files',
  ]);
});

test('the same path with another method', () => {
  assert.deepEqual(found('| `POST /entries` |', '| `PUT /entries` |'), [
    'PUT /entries: in "App API routes", not in the OpenAPI file',
    'POST /entries: not in "App API routes"',
    'PUT /entries: named in the doc, not in the OpenAPI files',
  ]);
});

test('a route listed twice', () => {
  const row = '| `GET /coins` | Bearer | 200 | 401 | — |\n';
  assert.deepEqual(found(row, row + row), ['GET /coins: twice in "App API routes"']);
});

test('an admin route in the app’s table', () => {
  const row = '| `GET /health` | Public | 200 | — | — |\n';
  assert.deepEqual(found(row, `${row}| \`GET /admin/me\` | Viewer | 200 | 401 | — |\n`), [
    'GET /admin/me: in "App API routes", not in the OpenAPI file',
  ]);
});

test('the wrong sign-in', () => {
  assert.deepEqual(found('| `GET /coins` | Bearer |', '| `GET /coins` | Public |'), [
    'GET /coins: sign-in is "Public", but the OpenAPI file asks for one',
  ]);
  assert.deepEqual(found('| `GET /health` | Public |', '| `GET /health` | Bearer |'), [
    'GET /health: sign-in is "Bearer", but the OpenAPI file asks for none',
  ]);
});

test('the wrong statuses', () => {
  assert.deepEqual(found('| 401, 410 |', '| 401, 404, 410 |'), [
    'GET /entries: statuses are 200, 401, 404, 410, the OpenAPI file has 200, 401, 410',
  ]);
});

test('a code under a status the route doesn’t have, or that no contract has', () => {
  assert.deepEqual(found('410 `cursor_expired`', '409 `cursor_expired`'), [
    'GET /entries: a code under 409, which it doesn’t send',
  ]);
  assert.deepEqual(found('410 `cursor_expired`', '410 `cursor_expired`, `cursor_old`'), [
    'GET /entries: "cursor_old" is not in ErrorCode',
  ]);
});

test('words in backticks that aren’t codes are left alone', () => {
  assert.deepEqual(
    found('| 200 | 401 | — |', '| 200 | 401 | 401 only when `purpose` is set |'),
    [],
  );
});

test('paging, both ways', () => {
  assert.deepEqual(found('do: `GET /entries`', 'do: `GET /entries`, `GET /coins`'), [
    'GET /coins: listed as paged, but it takes no cursor',
  ]);
  const spec = app();
  Object.assign(spec.paths['/coins'].get, paged);
  assert.deepEqual(problems(DOC, spec, admin()), [
    'GET /coins: takes a cursor, but isn’t listed as paged',
  ]);
});

test('a table or the paging line that is gone is a problem, not a pass', () => {
  assert.ok(found('### admin-api routes', '### Others').includes('no "admin-api routes" table'));
  assert.ok(found('The ones that do:', 'Some:').includes('no list of paged routes'));
});
