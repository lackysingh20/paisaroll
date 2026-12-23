import type { RouteConfig } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { adminRoutes } from '../src/admin';

/** security.md §8: request bodies are strict objects, so an unknown key is refused. */
const bodies = (adminRoutes as readonly RouteConfig[])
  .filter((r) => r.request?.body)
  .map((r) => {
    const media = r.request!.body!.content['application/json'] as { schema: unknown };
    return [r.operationId!, media.schema] as const;
  });

type Parse = { safeParse: (v: unknown) => { success: boolean } };

/** Every plain object inside a schema, the body included (records excepted: their keys are data). */
function objectsIn(schema: unknown, path = '$'): [string, { shape: Record<string, unknown> }][] {
  const def = (schema as { def?: { type?: string; innerType?: unknown; shape?: unknown } }).def;
  if (!def) return [];
  if (def.type === 'optional' || def.type === 'nullable' || def.type === 'default') {
    return objectsIn(def.innerType, path);
  }
  if (def.type !== 'object') return [];
  const shape = (schema as { shape: Record<string, unknown> }).shape;
  return [
    [path, schema as { shape: Record<string, unknown> }],
    ...Object.entries(shape).flatMap(([k, v]) => objectsIn(v, `${path}.${k}`)),
  ];
}

describe('admin request bodies refuse unknown keys (security.md §8)', () => {
  it('has the 15 admin write bodies', () => {
    expect(bodies).toHaveLength(15);
  });

  it.each(bodies)('%s: every object in the body is strict', (_op, schema) => {
    const loose = objectsIn(schema)
      .filter(([, o]) => {
        const catchall = (o as unknown as { def: { catchall?: { def?: { type?: string } } } }).def
          .catchall;
        return catchall?.def?.type !== 'never';
      })
      .map(([path]) => path);
    expect(loose).toEqual([]);
  });

  it('refuses an unknown key nested in the config publish body', () => {
    const publish = bodies.find(([op]) => op === 'adminPublishConfig')![1] as Parse;
    const good = {
      baseVersion: 1,
      flags: { plusEnabled: false },
      values: { sync_epoch: 1 },
      minSupportedAppVersion: { android: '1.0.0', ios: '1.0.0' },
      reason: 'Raise the oldest app version, ticket 77',
    };
    expect(publish.safeParse(good).success).toBe(true);
    const nested = {
      ...good,
      minSupportedAppVersion: { ...good.minSupportedAppVersion, web: 'x' },
    };
    expect(publish.safeParse(nested).success).toBe(false);
  });
});
