/**
 * Where the time of large statement uploads goes: the real api and the real parser, with Cloud Run's
 * queue between them simulated (docs/qa/uploads.md).
 *   PERF_DATABASE_URL=postgres://… node --import tsx test/perf/uploads.ts <pdf> <at once> <parses at once> <parser url>…
 * One parser url for each instance; start them yourself, each on one core. The database must be
 * empty: the script migrates it and adds its own members.
 */
import { serve } from '@hono/node-server';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { StatementPreview as Preview } from '@paisaroll/contracts';
import type { z } from 'zod';
import { createApp } from '../../src/app';
import { seedLoadUsers } from '../../src/modules/loadtest/seed';
import { connect } from './connect';

const [file, atOnce, concurrency, ...parsers] = process.argv.slice(2);
if (!file || parsers.length === 0)
  throw new Error('usage: uploads.ts <pdf> <at once> <parses> <url>…');

/**
 * Cloud Run at its maximum of instances: a request waits for a free place for 10 seconds, or 3.5
 * times the start-up time if that is longer, and is then refused with 429
 * (docs.cloud.google.com/run/docs/about-instance-autoscaling).
 */
const PENDING_MS = 10_000;
const free = parsers.flatMap((url) => Array.from({ length: Number(concurrency) }, () => url));
const waiting: ((url: string | null) => void)[] = [];
const parses: number[] = [];
let refused = 0;

const place = () =>
  new Promise<string | null>((resolve) => {
    const url = free.shift();
    if (url) return resolve(url);
    const timer = setTimeout(() => {
      waiting.splice(waiting.indexOf(give), 1);
      resolve(null);
    }, PENDING_MS);
    const give = (next: string | null) => {
      clearTimeout(timer);
      resolve(next);
    };
    waiting.push(give);
  });

async function bodyOf(req: IncomingMessage) {
  const parts: Buffer[] = [];
  for await (const part of req) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

const front = createServer((req, res) => {
  void (async () => {
    const body = await bodyOf(req);
    const url = await place();
    if (!url) {
      refused += 1;
      res.writeHead(429).end('Rate exceeded.');
      return;
    }
    const from = performance.now();
    // An instance keeps parsing when its caller has gone, so the place is freed only at the end.
    const out = await fetch(new URL('/v1/parse', url), {
      method: 'POST',
      body,
      headers: { 'content-type': req.headers['content-type']! },
    });
    const text = await out.text();
    parses.push((performance.now() - from) / 1000);
    const next = waiting.shift();
    if (next) next(url);
    else free.push(url);
    res.writeHead(out.status, { 'content-type': 'application/json' }).end(text);
  })();
});
await new Promise<void>((resolve) => front.listen(0, '127.0.0.1', resolve));

const { db, pool, deps: base } = connect('2026-12-05T04:30:00.000Z');
await migrate(db, {
  migrationsFolder: fileURLToPath(new URL('../../../../packages/db/migrations', import.meta.url)),
});
const statementParserUrl = `http://127.0.0.1:${(front.address() as AddressInfo).port}`;
const deps = { ...base, config: { ...base.config, statementParserUrl } };
const members = await seedLoadUsers(deps, Number(atOnce));
const api = serve({ fetch: createApp(deps).fetch, port: 0, hostname: '127.0.0.1' });
if (!api.listening) await new Promise((resolve) => api.once('listening', resolve));
const url = `http://127.0.0.1:${(api.address() as AddressInfo).port}/statements`;

const pdf = new Blob([readFileSync(file)], { type: 'application/pdf' });
const uploads = await Promise.all(
  members.map(async ({ accessToken }) => {
    const headers = { authorization: `Bearer ${accessToken}` };
    const form = new FormData();
    form.set('file', pdf, 'statement.pdf');
    form.set('consentDocumentVersion', '1.0');
    const from = performance.now();
    const res = await fetch(url, { method: 'POST', body: form, headers });
    const seconds = (performance.now() - from) / 1000;
    const body = (await res.json()) as z.infer<typeof Preview> & { error?: { code: string } };
    if (!res.ok) return { seconds, code: body.error!.code, apply: null };
    const applyFrom = performance.now();
    const applied = await fetch(`${url}/${body.statementId}/apply`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ bills: body.found.bills.slice(0, 30), spends: [] }),
    });
    if (!applied.ok) throw new Error(`apply answered ${applied.status}: ${await applied.text()}`);
    return { seconds, code: 'parsed', apply: performance.now() - applyFrom };
  }),
);

const middle = (all: number[]) => all.sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? NaN;
const parsed = uploads.filter((u) => u.code === 'parsed');
console.warn(
  JSON.stringify({
    file: file.split('/').at(-1),
    parsed: `${parsed.length} of ${uploads.length}`,
    codes: [...new Set(uploads.map((u) => u.code))],
    refusedByCloudRun: refused,
    parseMedianS: Number(middle(parses).toFixed(1)),
    answerMedianS: Number(middle(uploads.map((u) => u.seconds)).toFixed(1)),
    answerLastS: Number(Math.max(...uploads.map((u) => u.seconds)).toFixed(1)),
    outsideTheParserMs:
      uploads.length === 1 ? Math.round((uploads[0]!.seconds - parses[0]!) * 1000) : null,
    applyMedianMs: Math.round(middle(parsed.map((u) => u.apply!))),
  }),
);
api.close();
front.close();
await pool.end();
process.exit(0);
