import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OUTPUTS, serialise } from '../scripts/generate-openapi';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const documents = Object.entries(OUTPUTS).map(([file, build]) => ({
  file,
  doc: JSON.parse(serialise(build())) as Record<string, Json>,
}));

/** Every [propertyName, schema] pair anywhere in the document. */
function properties(node: Json, out: [string, Json][] = []): [string, Json][] {
  if (Array.isArray(node)) {
    for (const item of node) properties(item, out);
  } else if (node && typeof node === 'object') {
    const props = node.properties;
    if (props && typeof props === 'object' && !Array.isArray(props)) {
      for (const [name, schema] of Object.entries(props)) out.push([name, schema]);
    }
    for (const value of Object.values(node)) properties(value, out);
  }
  return out;
}

function operations(doc: Record<string, Json>) {
  const paths = doc.paths as Record<string, Record<string, Record<string, Json>>>;
  return Object.entries(paths).flatMap(([path, item]) =>
    Object.entries(item).map(([method, op]) => ({ path, method, op })),
  );
}

describe.each(documents)('$file', ({ file, doc }) => {
  it('is OpenAPI 3.1', () => {
    expect(doc.openapi).toBe('3.1.0');
  });

  it('matches the committed file (run `pnpm openapi` after changing a contract)', () => {
    const committed = readFileSync(new URL(`../openapi/${file}`, import.meta.url), 'utf8');
    expect(JSON.parse(committed)).toEqual(doc);
  });

  // Product rule 1: users never see a score, weight, threshold, rank or numeric level. The list
  // matches the engine's compile-time guard (engine-spec.md §2.2).
  it('exposes no score, weight, threshold, rank, plank, point, anchor, component or level field', () => {
    const forbidden = properties(doc)
      .map(([name]) => name)
      .filter(
        (name) =>
          /score|weight|threshold|rank|plank|points|anchors|components/i.test(name) ||
          /^level$/i.test(name),
      );
    expect(forbidden).toEqual([]);
  });

  // Product rule 4: money is integer paise.
  it('types every paise field as an integer', () => {
    const notInteger = properties(doc)
      .filter(([name]) => /paise$/i.test(name))
      .filter(([, schema]) => {
        const s = schema as Record<string, Json>;
        const types = Array.isArray(s.type) ? s.type : [s.type];
        return !types.includes('integer');
      })
      .map(([name]) => name);
    expect(notInteger).toEqual([]);
  });

  it('gives every operation a unique id, a tag and a success response', () => {
    const ops = operations(doc);
    const ids = ops.map(({ op }) => op.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { op } of ops) {
      expect(op.operationId).toEqual(expect.any(String));
      expect(op.tags).toEqual([expect.any(String)]);
      expect(Object.keys(op.responses as object).some((status) => status.startsWith('2'))).toBe(
        true,
      );
    }
  });

  it('serves health at /health, never /healthz', () => {
    const paths = Object.keys(doc.paths as object);
    expect(paths).toContain('/health');
    expect(paths.filter((p) => p.endsWith('z'))).toEqual([]);
  });
});

describe('admin API', () => {
  const admin = documents.find((d) => d.file === 'admin-openapi.json')!.doc;

  it('requires IAP on every route except health', () => {
    for (const { path, op } of operations(admin)) {
      if (path === '/health') continue;
      expect(op.security, path).toEqual([{ iap: [] }]);
    }
  });

  it('keeps every admin route under /admin', () => {
    const paths = Object.keys(admin.paths as object).filter((p) => p !== '/health');
    expect(paths.every((p) => p.startsWith('/admin/'))).toBe(true);
  });
});

describe('app API', () => {
  it('takes an Idempotency-Key on every write that moves coins or money between goals', () => {
    const NEEDS_KEY = ['buyStreakFreeze', 'buyTheme', 'createGoalDeposit', 'markBillPaid'];
    for (const { op } of operations(documents.find((d) => d.file === 'openapi.json')!.doc)) {
      if (!NEEDS_KEY.includes(op.operationId as string)) continue;
      const params = (op.parameters ?? []) as { name: string; in: string; required?: boolean }[];
      expect(params, String(op.operationId)).toContainEqual(
        expect.objectContaining({ name: 'idempotency-key', in: 'header', required: true }),
      );
    }
  });

  const app = documents.find((d) => d.file === 'openapi.json')!.doc;
  const PUBLIC = new Set([
    'getHealth',
    'getConfig',
    'sendOtp',
    'verifyOtp',
    'refreshTokens',
    'revenuecatWebhook',
    'countFunnelStep',
    'sendWebDeletionOtp',
    'requestWebDeletion',
  ]);

  it('requires a bearer token on every route that is not public', () => {
    for (const { op } of operations(app)) {
      if (PUBLIC.has(op.operationId as string)) {
        expect(op.security, String(op.operationId)).toBeUndefined();
      } else {
        expect(op.security, String(op.operationId)).toEqual([{ bearerAuth: [] }]);
      }
    }
  });
});
