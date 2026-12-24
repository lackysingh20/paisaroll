/**
 * Every response is checked with the contract's own zod schemas (packages/contracts) and with the
 * api tests' score finder (product rule 1), so nothing here restates either.
 */
import { isDeepStrictEqual } from 'node:util';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = new URL('../../../', import.meta.url);
const require = createRequire(new URL('packages/contracts/package.json', root));
const { tsImport } = await import(pathToFileURL(require.resolve('tsx/esm/api')).href);
const load = (path) => tsImport(new URL(path, root).href, import.meta.url);

const { appRoutes } = await load('packages/contracts/src/index.ts');
const { scoreLike } = await load('apps/api/test/support/no-score.ts');

const routes = appRoutes
  .map((r) => ({
    route: r,
    method: r.method.toUpperCase(),
    path: new RegExp(`^${r.path.replace(/\{[^}]+\}/g, '[^/]+')}$`),
    params: r.path.split('{').length,
  }))
  // "/themes/{theme}" also matches a fixed path of the same shape: the most fixed one wins.
  .sort((a, b) => a.params - b.params);

/** What is wrong with a response, in words; an empty list when it keeps to the contract. */
export function contractProblems(method, path, status, body) {
  const route = routes.find((r) => r.method === method && r.path.test(path.split('?')[0]))?.route;
  if (!route) return ['the contract has no such route'];
  const declared = route.responses[status];
  if (!declared) return [`the contract declares no ${status}`];
  const schema = declared.content?.['application/json']?.schema;
  if (!schema) return body === undefined ? [] : ['the contract declares no body'];
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
  }
  return [
    // zod strips unknown keys, so a difference means a field the contract doesn't have.
    ...(isDeepStrictEqual(parsed.data, body) ? [] : ['fields that are not in the contract']),
    ...scoreLike(body).map((s) => `product rule 1: ${s}`),
  ];
}
