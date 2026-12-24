import { fireEvent, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, me, renderApp } from './support';

/** A-10's CSV file (api.md, "A-10"). admin-api writes it; the console saves it as it came. */
const read = (path: string) => readFileSync(resolve(import.meta.dirname, '../../..', path), 'utf8');

afterEach(() => vi.restoreAllMocks());

describe('A-10 CSV file', () => {
  it('has the columns api.md lists, in that order, and they are the ones on the list', () => {
    const doc = /Columns, in this order: ([^.]+)\./.exec(read('docs/engineering/api.md'))![1]!;
    const documented = [...doc.matchAll(/`([a-z_]+)`/g)].map((m) => m[1]!);
    const code = /const CSV_HEADER = \[([^\]]+)\]/.exec(read('apps/api/src/admin/audit.ts'))![1]!;
    expect([...code.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]!)).toEqual(documented);

    const entry = /AdminAuditEntry: \{([\s\S]*?)\n {4}\};/.exec(
      read('apps/admin/src/api/schema.d.ts'),
    )![1]!;
    const fields = [...entry.matchAll(/^ {6}([a-zA-Z]+)\??:/gm)].map((m) =>
      m[1]!.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`),
    );
    expect(fields).toEqual(documented);
  });

  it('is saved byte for byte: byte order mark, Hindi, ₹, escaped formulas and line ends', async () => {
    const file =
      '\uFEFFid,at,actor_type,actor,action,target_user_id,reason\r\n' +
      `1,2026-12-02T04:00:00.000Z,staff,s1,coins.adjust,u1,"'=1+1, ""टिकट"" ₹500"\r\n`;
    fakeApi({
      'GET /admin/me': me('admin'),
      'GET /admin/audit': { status: 200, body: { items: [], nextCursor: null } },
    });
    const rest = globalThis.fetch;
    vi.stubGlobal('fetch', async (request: Request) =>
      new URL(request.url).pathname === '/admin/audit/export'
        ? new Response(new TextEncoder().encode(file), {
            headers: { 'content-type': 'text/csv; charset=utf-8' },
          })
        : rest(request),
    );
    const saved: Blob[] = [];
    const createObjectURL = vi.fn((b: Blob) => (saved.push(b), 'blob:audit'));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderApp('/audit');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    const bytes = [...new Uint8Array(await saved[0]!.arrayBuffer())];
    expect(bytes).toEqual([...new TextEncoder().encode(file)]);
  });
});
