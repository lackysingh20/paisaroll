/**
 * Every request the app makes fits the contract (packages/contracts/openapi/openapi.json). TypeScript
 * checks the typed client's calls only as far as no cast hides them, and not the two requests built
 * by hand, nor the values sync sends. So the calls are read from the source, and the hand-made ones
 * and sync's are run and checked as they go out.
 */
import * as ts from 'typescript';

import { fakeServer, resetPhones, spend, startPhone } from '@/core/outbox/testing/sync-harness';
import { uploadStatement } from '@/features/statements/data/upload';

import { createAuthFetch } from './auth-fetch';
import { loadDeviceId } from './device';

const mockBytes = jest.fn(async () => new Uint8Array([1]));
jest.mock('expo-file-system', () => ({
  File: class {
    bytes = mockBytes;
    delete() {}
  },
}));

// The app's tsconfig has no Node types.
declare const __dirname: string;
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs') as {
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string, options: { recursive: true }): string[];
};
const path = require('node:path') as { join(...parts: string[]): string };
/* eslint-enable @typescript-eslint/no-require-imports */

interface Schema {
  $ref?: string;
  type?: string | string[];
  enum?: unknown[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  oneOf?: Schema[];
  anyOf?: Schema[];
  allOf?: Schema[];
  pattern?: string;
  format?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  minItems?: number;
  maxItems?: number;
}
interface Operation {
  parameters?: {
    name: string;
    in: 'path' | 'query' | 'header';
    required?: boolean;
    schema: Schema;
  }[];
  requestBody?: { required?: boolean; content: Record<string, { schema: Schema }> };
}
const SRC = path.join(__dirname, '../..');
const contract = JSON.parse(
  fs.readFileSync(path.join(SRC, '../../../packages/contracts/openapi/openapi.json'), 'utf8'),
) as {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
};

const resolve = (schema: Schema): Schema =>
  schema.$ref ? resolve(contract.components.schemas[schema.$ref.split('/').at(-1)!]!) : schema;

const typeOf = (value: unknown) =>
  value === null
    ? 'null'
    : Array.isArray(value)
      ? 'array'
      : Number.isInteger(value)
        ? 'integer'
        : typeof value;

/** What is wrong with a value, by the JSON Schema words the contract uses. Empty when it fits. */
function problems(ref: Schema, value: unknown, at = 'body'): string[] {
  const schema = resolve(ref);
  const found: string[] = [];
  const say = (ok: boolean, what: string) => ok || found.push(`${at} ${what}`);
  for (const part of schema.allOf ?? []) found.push(...problems(part, value, at));
  const choices = schema.oneOf ?? schema.anyOf;
  if (choices) {
    const tried = choices.map((choice) => problems(choice, value, at));
    say(
      tried.some((t) => t.length === 0),
      `fits none of ${choices.length}: ${tried.join(' | ')}`,
    );
  }
  const type = typeOf(value);
  if (schema.type) {
    const types = [schema.type].flat();
    say(types.includes(type) || (type === 'integer' && types.includes('number')), `is ${type}`);
  }
  if (schema.enum) say(schema.enum.includes(value), `${String(value)} is not in the list`);
  if (typeof value === 'string') {
    if (schema.pattern) say(new RegExp(schema.pattern).test(value), `isn't ${schema.pattern}`);
    if (schema.format === 'uuid')
      say(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value), 'isn’t a uuid');
    if (schema.format?.startsWith('date')) say(!Number.isNaN(Date.parse(value)), 'isn’t a date');
    say(value.length >= (schema.minLength ?? 0), 'is too short');
    say(value.length <= (schema.maxLength ?? Infinity), 'is too long');
  }
  if (typeof value === 'number') {
    say(value >= (schema.minimum ?? -Infinity), 'is too small');
    say(value > (schema.exclusiveMinimum ?? -Infinity), 'is too small');
    say(value <= (schema.maximum ?? Infinity), 'is too big');
  }
  if (Array.isArray(value)) {
    say(value.length >= (schema.minItems ?? 0), 'has too few');
    say(value.length <= (schema.maxItems ?? Infinity), 'has too many');
    if (schema.items)
      value.forEach((v, i) => found.push(...problems(schema.items!, v, `${at}[${i}]`)));
  } else if (type === 'object' && schema.properties) {
    const object = value as Record<string, unknown>;
    for (const name of schema.required ?? []) say(name in object, `has no ${name}`);
    for (const [name, v] of Object.entries(object)) {
      const property = schema.properties[name];
      if (property) found.push(...problems(property, v, `${at}.${name}`));
      else say(typeof schema.additionalProperties === 'object', `has an unknown ${name}`);
    }
  }
  return found;
}

/** The contract's operation for a method and a path as sent, ids filled in. */
function operationFor(method: string, pathname: string): { route: string; operation: Operation } {
  const matches = Object.entries(contract.paths)
    .filter(([route]) => new RegExp(`^${route.replace(/\{\w+\}/g, '[^/]+')}$`).test(pathname))
    .sort(([a], [b]) => a.split('{').length - b.split('{').length); // a fixed path before an id
  const operation = matches[0]?.[1][method.toLowerCase()];
  if (!operation) throw new Error(`${method} ${pathname} is not in the contract`);
  return { route: `${method} ${matches[0]![0]}`, operation };
}

/** Checks a request on its way out, and says which route it was. */
async function check(request: Request): Promise<string> {
  const url = new URL(request.url);
  const { route, operation } = operationFor(request.method, url.pathname);
  const wrong: string[] = [];
  for (const { name, in: where, required, schema } of operation.parameters ?? []) {
    if (where === 'path') continue;
    const text = where === 'query' ? url.searchParams.get(name) : request.headers.get(name);
    if (text === null) {
      if (required) wrong.push(`no ${name}`);
    } else {
      const value = resolve(schema).type === 'integer' ? Number(text) : text;
      wrong.push(...problems(schema, value, name));
    }
  }
  const known = (operation.parameters ?? []).filter((p) => p.in === 'query').map((p) => p.name);
  for (const name of url.searchParams.keys())
    if (!known.includes(name)) wrong.push(`unknown ${name}`);
  const body = operation.requestBody?.content['application/json'];
  const text = request.method === 'GET' ? '' : await request.clone().text();
  if (body && text) wrong.push(...problems(body.schema, JSON.parse(text)));
  else if (text) wrong.push('a body the route doesn’t take');
  else if (operation.requestBody?.required) wrong.push('no body');
  expect({ route, wrong }).toEqual({ route, wrong: [] });
  return route;
}

describe('calls in the source', () => {
  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  const files = fs
    .readdirSync(SRC, { recursive: true })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$|\/testing\//.test(f));
  const sources = files.map((file) => ({
    file,
    text: fs.readFileSync(path.join(SRC, file), 'utf8'),
  }));

  /** An object literal's own names and values; null when it isn't one, or spreads another. */
  function literal(node: ts.Node | undefined): Map<string, ts.Node> | null {
    if (!node || !ts.isObjectLiteralExpression(node)) return null;
    const out = new Map<string, ts.Node>();
    for (const p of node.properties) {
      if (ts.isPropertyAssignment(p)) out.set(p.name.getText().replace(/['"]/g, ''), p.initializer);
      else if (ts.isShorthandPropertyAssignment(p)) out.set(p.name.text, p.name);
      else return null;
    }
    return out;
  }

  const calls: { at: string; method: string; route: string | null; options?: ts.Node }[] = [];
  for (const { file, text } of sources) {
    if (!/\.(GET|POST|PUT|PATCH|DELETE)\(/.test(text)) continue;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        METHODS.includes(node.expression.name.text)
      ) {
        const [route, options] = node.arguments;
        const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        calls.push({
          at: `${file}:${line}`,
          method: node.expression.name.text,
          route: route && ts.isStringLiteral(route) ? route.text : null,
          options,
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  it('are found, in core and in the features’ data', () => {
    expect(calls.length).toBeGreaterThan(80);
    expect(calls.some((c) => c.at.startsWith('core/outbox/sync.ts'))).toBe(true);
    expect(calls.some((c) => /^features\/\w+\/data\//.test(c.at))).toBe(true);
  });

  it.each(calls.map((c) => [`${c.at} ${c.method} ${c.route}`, c] as const))('%s', (_, call) => {
    const operation = contract.paths[call.route ?? '']?.[call.method.toLowerCase()];
    expect(operation).toBeDefined();
    const options = call.options ? literal(call.options) : new Map<string, ts.Node>();
    if (!options) return; // built elsewhere: TypeScript has it

    const given = options.has('params')
      ? literal(options.get('params'))
      : new Map<string, ts.Node>();
    for (const where of ['path', 'query', 'header'] as const) {
      const wanted = (operation!.parameters ?? []).filter((p) => p.in === where);
      const names = given && (given.has(where) ? literal(given.get(where)) : new Map());
      if (!names) continue;
      const sent = [...names.keys()].map((n: string) => n.toLowerCase());
      expect(wanted.map((p) => p.name.toLowerCase())).toEqual(expect.arrayContaining(sent));
      expect(sent).toEqual(
        expect.arrayContaining(wanted.filter((p) => p.required).map((p) => p.name.toLowerCase())),
      );
    }

    if (operation!.requestBody?.required) expect([...options.keys()]).toContain('body');
    if (!operation!.requestBody) expect([...options.keys()]).not.toContain('body');
    const body = literal(options.get('body'));
    const schema = operation!.requestBody?.content['application/json']?.schema;
    if (!body || !schema) return;
    const { properties, required = [] } = resolve(schema);
    if (!properties) return; // one of several shapes: TypeScript has it
    expect(Object.keys(properties)).toEqual(expect.arrayContaining([...body.keys()]));
    expect([...body.keys()]).toEqual(expect.arrayContaining(required));
  });

  it('the only requests built by hand are the refresh and the upload, checked below', () => {
    const byHand = sources
      .filter(({ text }) => /aseUrl\}\//.test(text))
      .map(({ file, text }) => [file, [...text.matchAll(/aseUrl\}(\/[^`]*)`/g)].map((m) => m[1])]);
    expect(byHand).toEqual([
      ['core/api/auth-fetch.ts', ['/auth/refresh']],
      ['features/statements/data/upload.ts', ['/statements']],
    ]);
  });
});

describe('requests as they go out', () => {
  const SESSION = {
    accessToken: 'access',
    accessExpiresAt: 0,
    refreshToken: 'refresh-token-of-a-real-length-0123456789abcdef',
    userId: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f',
  };

  it('the token refresh', async () => {
    const sent: string[] = [];
    const deviceId = await loadDeviceId();
    const { ensureFresh } = createAuthFetch({
      baseUrl: 'https://api.test',
      store: { load: async () => SESSION, save: async () => {}, clear: async () => {} },
      getDeviceId: () => deviceId,
      now: () => 0,
      onSignedOut: () => {},
      fetch: async (request) => {
        sent.push(await check(request));
        return Response.json({
          accessToken: 'a',
          accessTokenExpiresInSeconds: 900,
          refreshToken: 'r',
          refreshTokenExpiresInSeconds: 900,
        });
      },
    });
    await ensureFresh();
    expect(sent).toEqual(['POST /auth/refresh']);
  });

  it.each([undefined, 'secret'])('the statement upload (password: %s)', async (password) => {
    const parts = new Map<string, unknown>();
    const { fetch, FormData } = globalThis;
    // As Expo's: it keeps the file's part as the object it was given.
    globalThis.FormData = class {
      append(name: string, value: unknown) {
        parts.set(name, value);
      }
    } as never;
    const sent: string[] = [];
    globalThis.fetch = (async (url: string, init: { method: string }) => {
      sent.push(`${init.method} ${new URL(url).pathname}`);
      return Response.json({});
    }) as never;
    try {
      await uploadStatement(
        async () => SESSION,
        {
          file: { uri: 'file:///a.pdf', name: 'a.pdf' } as never,
          password,
          consentDocumentVersion: '1',
        },
        'https://api.test',
      );
    } finally {
      Object.assign(globalThis, { fetch, FormData });
    }
    expect(sent).toEqual(['POST /statements']);
    const body = operationFor('POST', '/statements').operation.requestBody!;
    const { properties, required } = resolve(body.content['multipart/form-data']!.schema);
    expect(Object.keys(properties!)).toEqual(expect.arrayContaining([...parts.keys()]));
    expect([...parts.keys()]).toEqual(expect.arrayContaining(required!));
    for (const [name, value] of parts)
      if (name !== 'file') expect(problems(properties![name]!, value, name)).toEqual([]);
  });

  it('sync: every kind of change, and the pull', async () => {
    await resetPhones();
    let clock = Date.parse('2026-12-10T06:30:00.000Z');
    const now = () => clock;
    const server = fakeServer({ now });
    const sent = new Set<string>();
    const ops = new Set<string>();
    const phone = await startPhone({
      now,
      wait: (until) => (clock = until),
      file: SESSION.userId,
      server: {
        fetch: async (request) => {
          sent.add(await check(request));
          if (request.method === 'POST') {
            const body = (await request.clone().json()) as { events?: { op: string }[] };
            body.events?.forEach((e) => ops.add(e.op));
          }
          return server.fetch(request);
        },
      },
    });
    const { store } = phone;
    const day = '2026-12-10';
    const kept = store.createEntry({ ...spend(10_000, day), note: 'chai' });
    const gone = store.createEntry(spend(20_000, day));
    store.createEntry({
      type: 'income',
      amountPaise: 50_000,
      incomeKind: 'gift',
      entryDate: day,
      source: 'manual',
    });
    await phone.drain();
    store.updateEntry(kept.id, { amountPaise: 15_000, note: null });
    store.deleteEntry(gone.id);
    store.markNoSpend('2026-12-09');
    store.queueDeposit({
      id: '0193a1b2-0000-7000-8000-000000000002',
      goalId: '0193a1b2-0000-7000-8000-000000000001',
      amountPaise: 5_000,
      depositDate: day,
      recordedAt: now(),
    });
    await phone.drain();
    phone.kill();
    expect([...sent].sort()).toEqual([
      'GET /entries',
      'POST /entries',
      'POST /goals/{id}/deposits',
    ]);
    expect([...ops].sort()).toEqual([
      'day.no_spend',
      'entry.create',
      'entry.delete',
      'entry.update',
    ]);
  });
});
