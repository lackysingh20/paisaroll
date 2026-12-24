/**
 * Hostile statement uploads, at the api (statement-parser.md owns the parse itself): bombs, files
 * that only claim to be a PDF, active content, file names and many uploads at once. Each is refused
 * or limited with a code `POST /statements` documents (api.md).
 */
import { uploadStatement } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { sql } from 'drizzle-orm';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOC_VERSION, expectContract, useHarness } from '../support/harness';

const h = useHarness();
const MB = 1024 * 1024;
const PDF = '%PDF-1.7\n';

/** The multipart bodies the parser got, as text, and its answer. */
let got: string[] = [];
let answer: () => Promise<{ status: number; body: unknown }>;
let server: Server;

const refuse = (status: number, code: string, message = 'Words from the parser.') =>
  Promise.resolve({ status, body: { code, message } });

beforeAll(async () => {
  server = createServer((req, res) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      got.push(Buffer.concat(chunks).toString('latin1'));
      const out = await answer();
      res.writeHead(out.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(out.body));
    })();
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

beforeEach(async () => {
  got = [];
  answer = () => refuse(400, 'unreadable');
  await h.db.execute(
    sql`update app_config set "values" = "values" || ${JSON.stringify({
      'consent.statement_processing.version': DOC_VERSION,
    })}::jsonb`,
  );
});

async function member(phone = '+919876543210') {
  const s = await h.signIn(phone);
  return { token: s.tokens.accessToken };
}

async function upload(
  token: string | null,
  content: string | Uint8Array,
  name = 'statement.pdf',
  type = 'application/pdf',
) {
  const form = new FormData();
  form.set('file', new File([content as BlobPart], name, { type }));
  form.set('consentDocumentVersion', DOC_VERSION);
  const res = await h.app.request('/statements', {
    method: 'POST',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      'x-forwarded-for': '203.0.113.10, 35.191.0.1',
    },
    body: form,
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: JSON.parse(text), text };
}

const rows = () => h.db.select().from(schema.statements);

describe('a PDF bomb', () => {
  it.each([
    ['too many pages', 413, 'too_large', 413, 'statement_too_large'],
    ['deep compression, stopped at the memory cap', 400, 'unreadable', 422, 'statement_unreadable'],
  ])('%s: the parser’s refusal reaches the member', async (_, from, code, status, expected) => {
    const m = await member();
    answer = () => refuse(from, code);
    const res = await upload(m.token, `${PDF}bomb`);
    expectContract(res, uploadStatement, status);
    expect(res.body.error.code).toBe(expected);
    expect(await rows()).toMatchObject([{ status: 'failed', failureCode: code, pattern: null }]);
  });

  it('that takes the parser down is a 503, and still counts toward the 5 a day', async () => {
    const m = await member();
    answer = () => Promise.resolve({ status: 502, body: '<html>Bad gateway</html>' });
    for (let i = 0; i < 5; i += 1) {
      const res = await upload(m.token, `${PDF}bomb`);
      expectContract(res, uploadStatement, 503);
      expect(res.body.error.code).toBe('statement_parser_unavailable');
    }
    expectContract(await upload(m.token, `${PDF}bomb`), uploadStatement, 429);
    expect(got).toHaveLength(5);
  });
});

describe('a file that claims to be a PDF', () => {
  it.each([
    ['a zip', 'PK\u0003\u0004 archive'],
    ['a program', 'MZ\u0090 program'],
    ['a web page', '<html><script>alert(1)</script></html>'],
    ['an empty file', ''],
    ['the marker after the first 1024 bytes', `${' '.repeat(1024)}${PDF}`],
  ])('%s is refused by its content, whatever its name and type say', async (_, content) => {
    const m = await member();
    const res = await upload(m.token, content, 'statement.pdf', 'application/pdf');
    expectContract(res, uploadStatement, 422);
    expect(res.body.error.code).toBe('statement_not_pdf');
    expect(got).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  it('a web page with the marker inside goes to the parser, and is never sent back', async () => {
    const m = await member();
    const res = await upload(m.token, `<html>${PDF}<script>alert(1)</script></html>`);
    expectContract(res, uploadStatement, 422);
    expect(res.body.error.code).toBe('statement_unreadable');
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.text).not.toContain('<script>');
  });
});

describe('a PDF with JavaScript or an embedded file', () => {
  it('is never stored or sent back: only the parser sees it', async () => {
    const m = await member();
    const active = `${PDF}<</OpenAction<</S/JavaScript/JS(app.alert(1))>>/EmbeddedFiles 1 0 R>> MZ-evil`;
    const res = await upload(m.token, active);
    expectContract(res, uploadStatement, 422);
    expect(got).toHaveLength(1);
    expect(res.text).not.toMatch(/JavaScript|MZ-evil/);
    // Everything the database kept of it, in every table that an upload writes.
    const kept = JSON.stringify([
      await rows(),
      await h.db.select().from(schema.consents),
      await h.db.select().from(schema.auditLog),
    ]);
    expect(kept).not.toMatch(/JavaScript|OpenAction|EmbeddedFiles|MZ-evil/);
  });
});

describe('a file name with path tricks', () => {
  it.each([
    ['../../../../etc/passwd'],
    ['..\\..\\windows\\system32\\evil.pdf'],
    ['/etc/cron.d/evil'],
    ['%2e%2e%2fevil.pdf'],
    ['evil.pdf\u0000.sh'],
    ['a"; filename="evil.sh'],
    ['evil\r\nX-Injected: 1.pdf'],
    [`${'evil'.repeat(2_000)}.pdf`],
  ])('%j never leaves the api: the parser gets its own name', async (name) => {
    const m = await member();
    const res = await upload(m.token, `${PDF}x`, name);
    expectContract(res, uploadStatement, 422);
    expect(got).toHaveLength(1);
    expect(got[0]!.match(/filename="[^"]*"/g)).toEqual(['filename="statement.pdf"']);
    expect(got[0]).not.toMatch(/evil|passwd|X-Injected/);
    const kept = JSON.stringify([await rows(), await h.db.select().from(schema.auditLog)]);
    expect(kept).not.toMatch(/evil|passwd/);
    expect(res.text).not.toMatch(/evil|passwd/);
  });
});

describe('many uploads at once from one member', () => {
  /** Holds every parse until `finish` is called. */
  function slowParser() {
    let finish!: () => void;
    const held = new Promise<void>((ok) => (finish = ok));
    answer = async () => {
      await held;
      return refuse(422, 'too_short');
    };
    return finish;
  }
  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 200 && !ok(); i += 1) await new Promise((r) => setTimeout(r, 10));
    expect(ok()).toBe(true);
  };

  it('takes one at a time: the rest get 429 and don’t use up the day', async () => {
    const m = await member();
    const finish = slowParser();
    const first = upload(m.token, `${PDF}1`);
    await until(() => got.length === 1);

    const rest = await Promise.all(
      Array.from({ length: 8 }, (_, i) => upload(m.token, `${PDF}${i + 2}`)),
    );
    for (const res of rest) {
      expectContract(res, uploadStatement, 429);
      expect(res.body.error.code).toBe('rate_limited');
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    }
    expect(got).toHaveLength(1);

    finish();
    expect((await first).status).toBe(422);
    for (let i = 0; i < 4; i += 1) {
      expect((await upload(m.token, `${PDF}later`)).status).toBe(422);
    }
    expect((await upload(m.token, `${PDF}sixth`)).status).toBe(429);
    expect(got).toHaveLength(5);
  });

  it('also when each one would be refused: big bodies can’t pile up in memory', async () => {
    const m = await member();
    const finish = slowParser();
    const first = upload(m.token, `${PDF}1`);
    await until(() => got.length === 1);
    const notPdf = new Uint8Array(5 * MB);
    const answers = await Promise.all(Array.from({ length: 4 }, () => upload(m.token, notPdf)));
    expect(answers.map((r) => r.status)).toEqual([429, 429, 429, 429]);
    finish();
    await first;
  });

  it('doesn’t hold up another member, or this member’s list of statements', async () => {
    const m = await member();
    const other = await member('+919812345678');
    const finish = slowParser();
    const first = upload(m.token, `${PDF}1`);
    await until(() => got.length === 1);
    const theirs = upload(other.token, `${PDF}2`);
    await until(() => got.length === 2);
    expect((await h.call('GET', '/statements', { token: m.token })).status).toBe(200);
    finish();
    expect([(await first).status, (await theirs).status]).toEqual([422, 422]);
  });

  it('lets the next one in after a refusal or a failure', async () => {
    const m = await member();
    expect((await upload(m.token, 'not a pdf')).status).toBe(422);
    expect((await upload(m.token, new Uint8Array(10 * MB + 100_000))).status).toBe(413);
    answer = () => Promise.resolve({ status: 500, body: null });
    expect((await upload(m.token, `${PDF}x`)).status).toBe(503);
    answer = () => refuse(422, 'too_short');
    expect((await upload(m.token, `${PDF}x`)).status).toBe(422);
  });

  it('without a session is refused before the file is read', async () => {
    const res = await upload(null, `${PDF}x`);
    expect(res.status).toBe(401);
    expect(got).toEqual([]);
  });
});
