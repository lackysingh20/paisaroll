import { getHealth } from '@paisaroll/contracts';
import { adminRoutes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import { createAdminRoutes, createIapVerifier, type AdminDeps } from '../../src/admin';
import { IAP_HEADER } from '../../src/admin/iap';
import { createRouter, notFound, onError, requestContext } from '../../src/core/http';
import type { ExportStore } from '../../src/core/storage';
import { sendExportReadyNotice } from '../../src/modules/notifications';
import { useHarness } from './harness';
import { FakeIap, TEST_IAP_AUDIENCE } from './iap';
import { watchErrors } from './declared-errors';
import { watchBodies } from './exact-responses';
import { watchResponses } from './no-score';

export type Role = 'viewer' | 'support' | 'admin';
export interface StaffIdentity {
  id: string;
  sub: string;
  email: string;
}

/**
 * admin-api over the shared test database. The app is composed the way `createAdminApp` will be
 * once WS-10 request R-2 lands: request context, error handler, `/health`, the admin routes.
 */
export function useAdminHarness(options: { exportStore?: ExportStore } = {}) {
  const h = useHarness();
  const iap = new FakeIap();
  const adminDeps: AdminDeps = {
    db: h.deps.db,
    clock: h.clock,
    logger: h.deps.logger,
    phoneCipher: h.deps.phoneCipher,
    phoneHash: h.deps.phoneHash,
    exportStore: options.exportStore ?? null,
    exportReadyNotice: (userId, exportId) => sendExportReadyNotice(h.deps, userId, { exportId }),
    iap: createIapVerifier({
      audience: TEST_IAP_AUDIENCE,
      clock: h.clock,
      fetchJwks: iap.fetchJwks,
    }),
  };

  const admin = createRouter();
  admin.use('*', requestContext(adminDeps.logger));
  admin.onError(onError(adminDeps.logger));
  admin.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  admin.route('/', createAdminRoutes(adminDeps));
  admin.notFound((c) => c.json(notFound(c.get('requestId')), 404));
  watchResponses(admin, 'admin-openapi.json', inject('routeLog'));
  watchErrors(admin, adminRoutes);
  watchBodies(admin, adminRoutes);

  const nowSeconds = () => Math.floor(h.clock.now().getTime() / 1000);

  /** Adds a staff member, already bound to a Google `sub` unless `bound: false`. */
  async function addStaff(
    role: Role,
    options: { email?: string; bound?: boolean; active?: boolean } = {},
  ): Promise<StaffIdentity> {
    const email = options.email ?? `${role}-${randomUUID().slice(0, 8)}@paisaroll.com`;
    const sub = `accounts.google.com:${randomUUID()}`;
    const [row] = await h.db
      .insert(schema.staffUsers)
      .values({
        email,
        sub: options.bound === false ? null : sub,
        role,
        active: options.active ?? true,
        createdBy: 'test',
      })
      .returning({ id: schema.staffUsers.id });
    return { id: row!.id, sub, email };
  }

  async function adminCall(
    method: string,
    path: string,
    options: {
      as?: { sub: string; email: string };
      assertion?: string;
      body?: unknown;
      headers?: Record<string, string>;
    } = {},
  ) {
    const headers: Record<string, string> = { ...options.headers };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    const assertion =
      options.assertion ?? (options.as ? iap.assertion(options.as, nowSeconds()) : undefined);
    if (assertion) headers[IAP_HEADER] = assertion;
    const res = await admin.request(path, {
      method,
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await res.text();
    // JSON is parsed; another body (the A-10 CSV export) is returned as text.
    const isJson = !text || /json/.test(res.headers.get('content-type') ?? '');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: any = isJson ? (text ? JSON.parse(text) : undefined) : text;
    return { status: res.status, headers: res.headers, body };
  }

  async function auditRows(action?: string) {
    const rows = await h.db.select().from(schema.auditLog);
    return action ? rows.filter((r) => r.action === action) : rows;
  }

  async function staffRow(id: string) {
    const [row] = await h.db.select().from(schema.staffUsers).where(eq(schema.staffUsers.id, id));
    return row;
  }

  return { ...h, iap, adminDeps, admin, nowSeconds, addStaff, adminCall, auditRows, staffRow };
}

/** Property names that must never appear in an admin response (product rule 1; testing §2.2). */
const SCORE_LIKE = /score|weight|threshold|rank|plank/i;

export function scoreLikeKeys(value: unknown, path = '$'): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => scoreLikeKeys(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => [
      ...(SCORE_LIKE.test(k) || k === 'level' ? [`${path}.${k}`] : []),
      ...scoreLikeKeys(v, `${path}.${k}`),
    ]);
  }
  return [];
}
