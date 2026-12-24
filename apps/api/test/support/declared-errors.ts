import type { RouteConfig } from '@hono/zod-openapi';
import { ErrorCode, ErrorResponse } from '@paisaroll/contracts';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

/**
 * Errors match the contract: every answer that isn't 2xx, in the whole integration run, has a
 * status its route declares, the documented shape, and a code api.md names for that route and
 * status. Both harnesses pass every response through `watchErrors`, whichever test asked for it.
 */

/** Codes any route may send, so api.md's tables don't repeat them. */
const SHARED: Record<number, readonly string[]> = {
  400: ['invalid_request'],
  401: ['unauthorized', 'token_expired', 'session_revoked'],
  403: ['deletion_scheduled', 'forbidden'],
  404: ['not_found'],
  500: ['internal_error'],
  503: ['internal_error'], // the database connection was lost (api.md)
};

/**
 * Two routes answer 400 to a body over 256 KB (`limitBody`) and their contract doesn't say so yet:
 * `proposal/error-conformance` adds it. Remove this once that is merged.
 */
const PROPOSED: Record<string, number> = {
  'POST /auth/logout': 400,
  'POST /privacy/delete/cancel': 400,
};

/** "POST /bills/{id}/paid" to the codes of its own by status, from api.md's tables. */
const documented = new Map(
  readFileSync(new URL('../../../../docs/engineering/api.md', import.meta.url), 'utf8')
    .split('\n')
    .flatMap((line) => {
      const [, route, , , , own] = line.split('|').map((cell) => cell.trim());
      const name = /^`([A-Z]+ \/[^`]*)`$/.exec(route ?? '')?.[1];
      if (!name || own === undefined) return [];
      const codes = own
        .split(';')
        .map((part): [number, string[]] => [
          Number(/\d{3}/.exec(part)?.[0]),
          [...part.matchAll(/`([a-z_\d]+)`/g)].map((m) => m[1]!),
        ]);
      return [[name, new Map(codes)] as const];
    }),
);

interface App {
  request: (path: string, init?: RequestInit) => Response | Promise<Response>;
}

/** What is wrong with an answer, or nothing. `route` is undefined for a path the api doesn't have. */
export function undeclared(
  route: RouteConfig | undefined,
  status: number,
  contentType: string | null,
  text: string,
): string[] {
  if (status >= 200 && status < 300) return [];
  const wrong: string[] = [];
  const name = route && `${route.method.toUpperCase()} ${route.path}`;
  // 500 and a 503 `internal_error` are every route's, and no route lists them (api.md): any other
  // code on a 503 the route doesn't declare still fails below. A path the api doesn't have is a 404,
  // or admin-api's 401, which comes before it looks at the path.
  const allowed = name
    ? status in route.responses || status === 500 || status === 503 || PROPOSED[name] === status
    : status === 404 || status === 401;
  if (!allowed) wrong.push(`${status} is not declared`);
  if (!/^application\/json\b/.test(contentType ?? '')) return [...wrong, 'the body is not JSON'];
  const body: unknown = JSON.parse(text);
  const parsed = ErrorResponse.strict().safeParse(body);
  if (!parsed.success) return [...wrong, `the body is not an ErrorResponse: ${text}`];
  // zod drops keys it doesn't know, so a difference is something the contract doesn't have.
  if (!isDeepStrictEqual(parsed.data, body)) wrong.push(`more than documented: ${text}`);
  const { code } = parsed.data.error;
  if (!ErrorCode.safeParse(code).success) wrong.push(`"${code}" is not in ErrorCode`);
  const own = name && documented.get(name)?.get(status);
  if (![...(SHARED[status] ?? []), ...(own ?? [])].includes(code))
    wrong.push(`${status} "${code}" is not in api.md for this route`);
  return wrong;
}

export function watchErrors(app: App, contract: readonly RouteConfig[]) {
  const known = contract
    .map((route) => ({
      route,
      method: route.method.toUpperCase(),
      path: new RegExp(`^${route.path.replace(/\{[^}]+\}/g, '[^/]+')}$`),
      // "/goals/{id}" also matches a fixed path of the same shape: the most fixed one wins.
      params: route.path.split('{').length,
    }))
    .toSorted((a, b) => a.params - b.params);
  const real = app.request.bind(app);
  app.request = async (path, init) => {
    const res = await real(path, init);
    const method = (init?.method ?? 'GET').toUpperCase();
    const found = known.find((r) => r.method === method && r.path.test(path.split('?')[0]!));
    const wrong = undeclared(
      found?.route,
      res.status,
      res.headers.get('content-type'),
      res.ok ? '' : await res.clone().text(),
    );
    if (wrong.length > 0)
      throw new Error(`not in the contract: ${method} ${path} answered ${wrong.join('; ')}`);
    return res;
  };
}
