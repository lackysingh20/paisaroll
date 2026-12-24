import { ErrorCode } from '@paisaroll/contracts';
import { ParseResult, ParserErrorCode } from '@paisaroll/contracts/internal';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppDeps } from '../../src/core/deps';
import { AppError } from '../../src/core/errors';
import { statementErrors } from '../../src/modules/statements/errors';
import { parseStatement } from '../../src/modules/statements/parser';
import { STATEMENT_POLICY } from '../../src/modules/statements/policy';

/**
 * The statements module against WS5's parser contract (statement-parser.md), without a database:
 * a real parser output (synthetic statement) and every error code the parser can send. Both come
 * from apps/statement-parser/tests/fixtures, which the parser's tests keep current.
 */

const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../statement-parser/tests/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;

/** The parser's status and message for each code (app/errors.py), kept current by the parser's tests. */
const PARSER_ERRORS = fixture('parse-errors.json') as Record<
  string,
  { status: number; message: string }
>;
/** The parser's own request and server errors aren't the user's to fix: a 503 (parser.ts). */
const SERVICE_SIDE = new Set(['invalid_request', 'internal_error']);

/** A real parser output, kept current by apps/statement-parser/tests/test_contract_outputs.py. */
const FIXTURE = fixture('parse-result.json');

let reply: { status: number; body: unknown } = { status: 200, body: FIXTURE };
let server: Server;
let deps: AppDeps;

beforeAll(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  deps = {
    config: { statementParserUrl: `http://127.0.0.1:${port}` },
    logger: { warn: () => undefined },
  } as unknown as AppDeps;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const parse = () =>
  parseStatement(deps, {
    file: new Blob(['%PDF-1.7 synthetic']),
    today: '2026-12-06' as never,
    requestId: 'req-12345678',
  });

describe('statement parser contract (statement-parser.md)', () => {
  it('reads a real parser output with the shared mirror, unchanged', async () => {
    expect(ParseResult.parse(FIXTURE)).toEqual(FIXTURE); // no field dropped, renamed or retyped
    reply = { status: 200, body: FIXTURE };
    expect(await parse()).toEqual({ ok: true, result: FIXTURE });
  });

  it('knows every error code the parser can send', () => {
    expect(Object.keys(PARSER_ERRORS).sort()).toEqual([...ParserErrorCode.options].sort());
  });

  it.each(ParserErrorCode.options.filter((code) => !SERVICE_SIDE.has(code)))(
    'passes %s on with the parser’s own words, under a contract error code',
    async (code) => {
      const { status, message } = PARSER_ERRORS[code]!;
      reply = { status, body: { code, message } };
      const outcome = await parse();
      expect(outcome).toEqual({ ok: false, code, message });
      if (outcome.ok) return;
      const error = statementErrors.parser(outcome.code, outcome.message);
      expect(ErrorCode.options).toContain(error.code);
      expect([error.code, error.status, error.message]).toEqual([
        `statement_${code}`,
        code === 'too_large' ? 413 : 422,
        message,
      ]);
    },
  );

  it.each([...SERVICE_SIDE])(
    'answers %s from the parser with 503 parser_unavailable',
    async (code) => {
      const { status, message } = PARSER_ERRORS[code]!;
      reply = { status, body: { code, message } };
      const error = await parse().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AppError);
      expect([(error as AppError).status, (error as AppError).code]).toEqual([
        503,
        'statement_parser_unavailable',
      ]);
    },
  );
});

/** What the parser reads (app/main.py, app/upload.py), kept current by tests/test_contract_request.py. */
const REQUEST = fixture('parse-request.json') as {
  method: string;
  path: string;
  contentType: string;
  fields: Record<string, { required: boolean; format: string }>;
  requestId: { header: string; pattern: string };
  maxFileBytes: number;
  maxRequestBytes: number;
};

describe('the request the api sends is the one the parser reads', () => {
  async function sent(input: { password?: string; requestId?: string }) {
    let seen: { req: Request; form: FormData } | undefined;
    const real = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const req = new Request(url as URL, init);
      seen = { req, form: await req.clone().formData() };
      return Response.json(FIXTURE);
    };
    try {
      await parseStatement(deps, {
        file: new Blob(['%PDF-1.7 synthetic']),
        today: '2026-12-06' as never,
        requestId: 'req-12345678',
        ...input,
      });
    } finally {
      globalThis.fetch = real;
    }
    return seen!;
  }

  it('goes to the parser’s path, as the form it reads', async () => {
    const { req } = await sent({});
    expect(req.method).toBe(REQUEST.method);
    expect(new URL(req.url).pathname).toBe(REQUEST.path);
    expect(req.headers.get('content-type')).toMatch(new RegExp(`^${REQUEST.contentType};`));
  });

  it('names every field as the parser does, and leaves out none it needs', async () => {
    const { form } = await sent({ password: 'CUST1234' });
    expect([...form.keys()].sort()).toEqual(Object.keys(REQUEST.fields).sort());
    const bare = [...(await sent({})).form.keys()];
    for (const [name, field] of Object.entries(REQUEST.fields)) {
      if (field.required) expect(bare).toContain(name);
    }
    for (const [name, value] of form.entries()) {
      const { format } = REQUEST.fields[name]!;
      expect(value instanceof Blob, name).toBe(format === 'binary');
      if (format === 'date') expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it.each(['req-12345678', 'short', 'has spaces and ₹'])(
    'sends a request id the parser accepts for %j',
    async (requestId) => {
      const { req } = await sent({ requestId });
      expect(req.headers.get(REQUEST.requestId.header)).toMatch(
        new RegExp(REQUEST.requestId.pattern),
      );
    },
  );

  it('allows files and requests of the same size', () => {
    expect([STATEMENT_POLICY.maxBytes, STATEMENT_POLICY.maxRequestBytes]).toEqual([
      REQUEST.maxFileBytes,
      REQUEST.maxRequestBytes,
    ]);
  });
});

describe('money from the parser is integer paise, or the answer is refused', () => {
  type Path = (string | number)[];
  /** Where each money field is, one path for every field name and place (first item of a list). */
  function moneyPaths(node: unknown, path: Path = []): Path[] {
    if (Array.isArray(node)) return node.length ? moneyPaths(node[0], [...path, 0]) : [];
    if (node === null || typeof node !== 'object') return [];
    return Object.entries(node).flatMap(([key, value]) =>
      key.endsWith('_paise') ? [[...path, key]] : moneyPaths(value, [...path, key]),
    );
  }
  const paths = moneyPaths(FIXTURE);

  it('finds every money field of the answer', () => {
    expect(paths.map((p) => p.join('.'))).toEqual([
      'transactions.0.amount_paise',
      'transactions.0.balance_paise',
      'salary.amount_paise',
      'bills.0.amount_paise',
      'pattern.average_monthly_debit_paise',
      'pattern.monthly_totals.0.debit_paise',
      'pattern.average_by_category.0.amount_paise',
      'pattern.top_categories.0.amount_paise',
      'closing_balance_paise',
    ]);
  });

  it.each(paths.map((p) => [p.join('.'), p] as const))('%s', async (_, path) => {
    for (const wrong of [1234.5, '123450', '1,234.50']) {
      const body = structuredClone(FIXTURE) as Record<string | number, unknown>;
      let at = body;
      for (const key of path.slice(0, -1)) at = at[key] as Record<string | number, unknown>;
      at[path.at(-1)!] = wrong;
      reply = { status: 200, body };
      await expect(parse(), String(wrong)).rejects.toMatchObject({
        status: 503,
        code: 'statement_parser_unavailable',
      });
    }
  });
});
