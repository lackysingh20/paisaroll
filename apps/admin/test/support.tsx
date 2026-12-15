import { createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type { Schemas, StaffRole } from '../src/api/client';
import { App, createQueryClient } from '../src/App';

export interface Recorded {
  method: string;
  path: string;
  search: string;
  body: unknown;
}

type Reply = { status: number; body?: unknown };
type Handler = (req: Recorded) => Reply | Promise<Reply>;

/**
 * A fake admin-api behind a stubbed `fetch`. Routes are "METHOD /path" with `:param` segments.
 * Unknown routes answer 404 so a screen calling something unexpected fails visibly.
 */
export function fakeApi(routes: Record<string, Handler | Reply>) {
  const calls: Recorded[] = [];
  const table = Object.entries(routes).map(([key, handler]) => {
    const [method, pattern] = key.split(' ') as [string, string];
    const regex = new RegExp(`^${pattern.replace(/:[^/]+/g, '[^/]+')}$`);
    return { method, regex, handler };
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      const text = request.method === 'GET' ? '' : await request.text();
      const rec: Recorded = {
        method: request.method,
        path: url.pathname,
        search: url.search,
        body: text ? JSON.parse(text) : undefined,
      };
      calls.push(rec);
      const hit = table.find((r) => r.method === rec.method && r.regex.test(rec.path));
      const reply: Reply = hit
        ? typeof hit.handler === 'function'
          ? await hit.handler(rec)
          : hit.handler
        : { status: 404, body: { error: { code: 'not_found', message: 'Not found.' } } };
      return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  return { calls, writes: () => calls.filter((c) => c.method !== 'GET') };
}

/** The signed-in staff member's `staff_users.id` in every test. */
export const ME_ID = '0193a1b2-0000-7000-8000-00000000a11e';

export const me = (role: StaffRole) => ({
  status: 200,
  body: { id: ME_ID, email: `${role}@paisaroll.com`, role },
});

export const USER_ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

export const userDetail = (over: Partial<Schemas['AdminUserDetail']> = {}) => ({
  id: USER_ID,
  phoneMasked: '+91 ••••• ••210',
  nameInitials: 'AR',
  createdAt: '2026-12-01T05:00:00.000Z',
  status: 'active' as const,
  emailMasked: 'a•••@g•••.com',
  consents: [
    {
      type: 'terms_privacy' as const,
      status: 'granted' as const,
      updatedAt: '2026-12-01T05:00:00.000Z',
    },
  ],
  devices: [
    {
      platform: 'android' as const,
      appVersion: '1.0.0',
      lastSeenAt: '2026-12-06T04:30:00.000Z',
      active: true,
    },
  ],
  otpLockedUntil: null,
  coinBalance: 70,
  privacyRequests: [],
  ...over,
});

export function renderApp(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const queryClient = createQueryClient();
  const utils = render(<App queryClient={queryClient} history={history} />);
  return { ...utils, history, queryClient };
}
