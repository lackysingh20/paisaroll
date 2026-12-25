import type { RouteConfig } from '@hono/zod-openapi';
import { isDeepStrictEqual } from 'node:util';
import type { z } from 'zod';

/**
 * Successes match the contract: every 2xx answer in the whole integration run has a status its
 * route declares, and a body that is exactly its schema, with nothing extra. Both harnesses pass
 * every response through `watchBodies`, whichever test asked for it. Errors are `watchErrors`'
 * (./declared-errors.ts).
 */

interface App {
  request: (path: string, init?: RequestInit) => Response | Promise<Response>;
}
type Content = Record<string, { schema: z.ZodType }>;

/** What is wrong with a 2xx answer, or nothing. */
export function inexact(
  route: RouteConfig,
  status: number,
  contentType: string | null,
  text: string,
): string[] {
  const declared = route.responses[status] as { content?: Content } | undefined;
  if (!declared) return [`${status} is not declared`];
  const type = contentType?.split(';')[0]?.trim();
  if (!declared.content) return text === '' ? [] : [`${status} declares no body, and sent one`];
  const schema = type && declared.content[type]?.schema;
  if (!schema) return [`${type ?? 'no content type'} is not declared for ${status}`];
  const body: unknown = type === 'application/json' ? JSON.parse(text) : text;
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return parsed.error.issues.map((i) => `${i.path.join('.') || 'the body'}: ${i.message}`);
  // zod drops keys it doesn't know, so a difference is something the contract doesn't have.
  return isDeepStrictEqual(parsed.data, body)
    ? []
    : [`not exactly the schema\n  sent: ${text}\n  schema: ${JSON.stringify(parsed.data)}`];
}

/**
 * paging.test.ts writes its content rows straight to the database with the author "test". The api
 * only ever writes the staff member's email (src/admin/content.ts), as the contract says.
 */
const SEEDED_AUTHOR = /^items\.\d+\.updatedBy: Invalid email address$/;

export function watchBodies(app: App, contract: readonly RouteConfig[]) {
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
    if (!res.ok) return res;
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'OPTIONS') return res; // a browser's CORS preflight, not a route
    const found = known.find((r) => r.method === method && r.path.test(path.split('?')[0]!));
    const wrong = (
      found
        ? inexact(
            found.route,
            res.status,
            res.headers.get('content-type'),
            await res.clone().text(),
          )
        : ['the contract has no such route']
    ).filter((w) => !SEEDED_AUTHOR.test(w));
    if (wrong.length > 0)
      throw new Error(`not in the contract: ${method} ${path} answered ${wrong.join('; ')}`);
    return res;
  };
}
