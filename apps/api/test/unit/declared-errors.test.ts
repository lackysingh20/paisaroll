import type { RouteConfig } from '@hono/zod-openapi';
import { applyStatement, appRoutes, listCycleEntries } from '@paisaroll/contracts';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { undeclared } from '../support/declared-errors';

/** The check every answer of the integration run goes through (support/declared-errors.ts). */
const JSON_TYPE = 'application/json; charset=UTF-8';
const answer = (code: string, extra = {}) =>
  JSON.stringify({ error: { code, message: 'Not found.', requestId: 'r1' }, ...extra });

describe('an error answer the contract does not have is refused', () => {
  const cycle = listCycleEntries as RouteConfig;
  it.each([
    ['its own code', cycle, 404, answer('tracker_not_set_up'), []],
    ['a shared code', cycle, 401, answer('token_expired'), []],
    ['a failure on our side', cycle, 500, answer('internal_error'), []],
    ['an unknown path', undefined, 404, answer('not_found'), []],
    ['a status it lacks', cycle, 423, answer('otp_locked'), ['423 is not declared', /otp_locked/]],
    ['another route’s code', cycle, 404, answer('quiz_not_taken'), [/not in api\.md for this/]],
    ['an invented code', cycle, 404, answer('oops'), [/not in ErrorCode/, /not in api\.md/]],
    ['an extra field', cycle, 404, answer('not_found', { debug: 1 }), [/not an ErrorResponse/]],
    [
      'an extra field inside',
      cycle,
      404,
      '{"error":{"code":"not_found","message":"Not found.","stack":"x"}}',
      [/more than documented/],
    ],
    ['another shape', cycle, 404, '{"message":"Not found."}', [/not an ErrorResponse/]],
  ] as const)('%s', (_name, route, status, text, wrong) => {
    const found = undeclared(route, status, JSON_TYPE, text);
    expect(found).toHaveLength(wrong.length);
    wrong.forEach((w, i) => expect(found[i]).toMatch(w));
  });

  it('a page instead of JSON', () => {
    const found = undeclared(applyStatement as RouteConfig, 404, 'text/html', '<h1>404</h1>');
    expect(found).toEqual(['the body is not JSON']);
  });
});

describe('api.md’s route tables', () => {
  const doc = readFileSync(
    new URL('../../../../docs/engineering/api.md', import.meta.url),
    'utf8',
  ).split('\n');
  const rows = new Map(
    doc.flatMap((line) => {
      const cells = line.split('|').map((c) => c.trim());
      const name = /^`([A-Z]+ \/[^`]*)`$/.exec(cells[1] ?? '')?.[1];
      return name && cells.length === 7 ? [[name, cells] as const] : [];
    }),
  );
  const routes = [...appRoutes, ...adminRoutes] as readonly RouteConfig[];

  it('hold every route once, with the statuses of its contract', () => {
    const contract = routes.map((r) => {
      const statuses = Object.keys(r.responses).map(Number);
      const list = (from: number, to: number) =>
        statuses.filter((s) => s >= from && s < to).join(', ') || '—';
      return [`${r.method.toUpperCase()} ${r.path}`, list(200, 300), list(400, 600)];
    });
    const documented = [...rows].map(([name, c]) => [name, c[3], c[4]]);
    expect(Object.fromEntries(documented.map(([n, ...s]) => [n, s]))).toEqual(
      Object.fromEntries(contract.map(([n, ...s]) => [n, s])),
    );
  });

  it('name codes only under a status the route declares', () => {
    for (const [name, cells] of rows) {
      const statuses = cells[4]!.split(', ');
      for (const [, status] of cells[5]!.matchAll(/(\d{3}) `/g)) {
        expect(statuses, name).toContain(status);
      }
    }
  });
});
