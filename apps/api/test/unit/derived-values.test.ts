import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * PRD §14.1 rule 2: coins, streaks, freezes, badges, the money type, the grade and the money level
 * are worked out by the server, which never takes them from the phone. No request may have a place
 * to put one.
 */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Node = { [key: string]: Json };

const DERIVED =
  /coin|streak|freeze|badge|grade|identity|level|moneytype|score|milestone|progress|pending|perday|setaside|leftuntil/i;

/** On and off switches for groups of notifications, named after what they are about. */
const SWITCHES = ['PUT /notification-prefs: goalsLevels', 'PUT /notification-prefs: coinsInvites'];

const doc = JSON.parse(
  readFileSync(
    new URL('../../../../packages/contracts/openapi/openapi.json', import.meta.url),
    'utf8',
  ),
) as Node;

/** Every property name a schema can take, through its references. */
function names(node: Json, root: Node, seen = new Set<string>()): string[] {
  if (Array.isArray(node)) return node.flatMap((n) => names(n, root, seen));
  if (node === null || typeof node !== 'object') return [];
  if (typeof node.$ref === 'string') {
    if (seen.has(node.$ref)) return [];
    seen.add(node.$ref);
    const target = node.$ref
      .slice(2)
      .split('/')
      .reduce<Json>((at, key) => (at as Node)[key]!, root);
    return names(target, root, seen);
  }
  return Object.entries(node).flatMap(([key, value]) =>
    key === 'properties'
      ? Object.entries(value as Node).flatMap(([name, own]) => [name, ...names(own, root, seen)])
      : names(value, root, seen),
  );
}

/** Method, path and property for every request value the server should have worked out itself. */
function derivedInRequests(root: Node) {
  let bodies = 0;
  const found: string[] = [];
  for (const [path, methods] of Object.entries(root.paths as Node)) {
    for (const [method, op] of Object.entries(methods as Node)) {
      const { requestBody, parameters } = op as Node;
      if (requestBody) bodies += 1;
      const sent = [
        ...names(requestBody ?? null, root),
        ...((parameters ?? []) as Node[]).map((p) => String(p.name)),
      ];
      found.push(
        ...sent.filter((n) => DERIVED.test(n)).map((n) => `${method.toUpperCase()} ${path}: ${n}`),
      );
    }
  }
  return { bodies, found };
}

it('no request has a field for something the server works out', () => {
  const { bodies, found } = derivedInRequests(doc);
  expect(bodies).toBeGreaterThan(25);
  expect(found).toEqual(SWITCHES);
});

it('one added through a reference would be found', () => {
  const root: Node = {
    components: { schemas: { Claim: { type: 'object', properties: { coinsEarned: {} } } } },
    paths: {
      '/x': {
        post: {
          requestBody: { schema: { properties: { a: { $ref: '#/components/schemas/Claim' } } } },
        },
      },
    },
  };
  expect(derivedInRequests(root).found).toEqual(['POST /x: coinsEarned']);
});
