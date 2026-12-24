import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, me, renderApp } from './support';

/** A-10's CSV export (PRD §13.10): the file, its name, its filters, and what staff see meanwhile. */
const noEntries = { status: 200, body: { items: [], nextCursor: null } };
const CSV = 'id,at,actor_type,actor,action\n1,2026-12-01T00:00:00Z,staff,s1,user.reveal\n';

let saved: { name: string; href: string }[];
let blobs: Blob[];

beforeEach(() => {
  saved = [];
  blobs = [];
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: (b: Blob) => {
        blobs.push(b);
        return 'blob:audit';
      },
      revokeObjectURL: () => {},
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, href: this.href });
  });
});
afterEach(() => vi.restoreAllMocks());

/** Serves the console, and `answer` for the export; `fakeApi` can't set a file's own headers. */
function serve(answer: () => Promise<Response>) {
  const api = fakeApi({ 'GET /admin/me': me('admin'), 'GET /admin/audit': noEntries });
  const rest = globalThis.fetch as unknown as (r: Request) => Promise<Response>;
  const exports: URL[] = [];
  vi.stubGlobal('fetch', (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname !== '/admin/audit/export') return rest(request);
    exports.push(url);
    return answer();
  });
  return { ...api, exports };
}

const csvFile = () =>
  new Response(CSV, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="paisaroll-audit-2026-12-05.csv"',
    },
  });

describe('A-10 CSV export', () => {
  it("saves admin-api's file, unchanged, under the name it gives", async () => {
    serve(() => Promise.resolve(csvFile()));
    renderApp('/audit');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({ name: 'paisaroll-audit-2026-12-05.csv', href: 'blob:audit' });
    expect(blobs[0]!.size).toBe(CSV.length);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sends every filter as the list does, both days included', async () => {
    const api = serve(() => Promise.resolve(csvFile()));
    const staff = '0193a1b2-0000-7000-8000-0000000000dd';
    renderApp(`/audit?actor=${staff}&from=2026-12-01&to=2026-12-03`);
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(api.exports).toHaveLength(1));
    expect(Object.fromEntries(api.exports[0]!.searchParams)).toEqual({
      actor: staff,
      from: '2026-11-30T18:30:00.000Z',
      to: '2026-12-03T18:30:00.000Z',
    });
  });

  it('can’t be started twice while it runs, and can again afterwards', async () => {
    let finish!: (r: Response) => void;
    const api = serve(() => new Promise<Response>((resolve) => (finish = resolve)));
    renderApp('/audit');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    const busy = (await screen.findByRole('button', { name: 'Exporting…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    fireEvent.click(busy);
    expect(api.exports).toHaveLength(1);
    act(() => finish(csvFile()));
    const again = (await screen.findByRole('button', { name: 'Export CSV' })) as HTMLButtonElement;
    expect(again.disabled).toBe(false);
  });

  it('says so when the server can’t be reached, and lets them try again', async () => {
    let up = false;
    serve(() => (up ? Promise.resolve(csvFile()) : Promise.reject(new TypeError('Failed'))));
    renderApp('/audit');
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/didn.t work/);
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
