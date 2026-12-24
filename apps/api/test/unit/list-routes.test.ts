import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * api.md rule 9: lists page by cursor. A GET whose answer is a list with no upper bound takes a
 * cursor, or is named here with the reason it doesn't. The table is
 * docs/qa/conformance/api-paging.md.
 */
const BOUNDED = {
  'GET /assessment': 'one item per reason, next step and flag',
  'GET /consents': 'one item per consent type',
  'GET /me/moments': 'one item per moment',
  'GET /categories/map': 'one item per category',
  'GET /insights/summary': 'one item per bucket',
  'GET /insights/daymap': 'the days of one cycle',
  'GET /badges': 'one item per badge',
  'GET /themes': 'one item per theme',
  'GET /admin/users/search': 'at most the one member with that phone number',
  'GET /admin/config/schema': 'one item per config key',
};
/** Unbounded and not paged yet: each has a held `proposal/`. Drop a line when its proposal merges. */
const HELD = {
  'GET /goals/{id}/deposits': 'proposal/goal-deposits-paging',
  'GET /goals': 'proposal/paging-goals',
  'GET /bills': 'proposal/paging-goals',
  'GET /cycles': 'proposal/paging-history',
  'GET /insights/monthly-reads': 'one a month; with the owner',
  'GET /statements': 'proposal/paging-history',
  'GET /devices': 'proposal/paging-account',
  'GET /coins/pending': 'one per held referral; with the owner',
  'GET /admin/users/{id}/referrals': 'proposal/paging-admin',
  'GET /admin/privacy/requests/{id}/notes': 'proposal/paging-admin',
  'GET /admin/staff': 'proposal/paging-admin',
};

interface Schema {
  $ref?: string;
  type?: string;
  maxItems?: number;
  properties?: Record<string, Schema>;
}
interface Operation {
  parameters?: { name: string; in: string }[];
  responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
}
interface Document {
  paths: Record<string, { get?: Operation }>;
  components: { schemas: Record<string, Schema> };
}

function listRoutes(file: string) {
  const doc = JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url),
      'utf8',
    ),
  ) as Document;
  const follow = (s: Schema | undefined): Schema | undefined =>
    s?.$ref ? doc.components.schemas[s.$ref.split('/').pop()!] : s;
  return Object.entries(doc.paths).flatMap(([path, { get }]) => {
    const body = follow(get?.responses['200']?.content?.['application/json']?.schema);
    const open = Object.values(body?.properties ?? {})
      .map(follow)
      .some((s) => s?.type === 'array' && s.maxItems === undefined);
    if (!open) return [];
    const query = (get!.parameters ?? []).filter((p) => p.in === 'query').map((p) => p.name);
    return [
      {
        route: `GET ${path}`,
        pages:
          query.includes('cursor') &&
          query.includes('limit') &&
          body!.properties!['nextCursor'] !== undefined,
      },
    ];
  });
}

describe('every list route pages, or says why it need not', () => {
  const routes = [...listRoutes('openapi.json'), ...listRoutes('admin-openapi.json')];

  it('no list without an upper bound is left out', () => {
    const known = { ...BOUNDED, ...HELD };
    expect(routes.filter((r) => !r.pages && !(r.route in known)).map((r) => r.route)).toEqual([]);
  });

  it('every reason above names a list route', () => {
    const all = routes.map((r) => r.route);
    expect(Object.keys({ ...BOUNDED, ...HELD }).filter((r) => !all.includes(r))).toEqual([]);
  });
});
