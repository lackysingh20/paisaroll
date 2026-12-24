import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { IAP_HEADER } from '../../src/admin/iap';
import { useAdminHarness, type StaffIdentity } from '../support/admin-harness';
import { ev, expense, istDay, nextPhone, rs } from './domain/helpers';

/**
 * A request that is far too big is refused, on every route that reads a body, before it is held in
 * memory (security.md §8). The routes come from the two OpenAPI specs, so a new one is covered
 * without being listed here.
 */
const h = useAdminHarness();

/** 256 KB (offline-sync.md §6) and a bit. */
const TOO_BIG = 256 * 1024 + 1024;
const ID = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';

interface Operation {
  requestBody?: { content: Record<string, unknown> };
}
/** `POST /goals/{id}/deposits` for every route of a spec that takes a JSON body. */
function jsonBodyRoutes(file: string): [string, string][] {
  const url = new URL(`../../../../packages/contracts/openapi/${file}`, import.meta.url);
  const { paths } = JSON.parse(readFileSync(url, 'utf8')) as {
    paths: Record<string, Record<string, Operation>>;
  };
  return Object.entries(paths).flatMap(([path, methods]) =>
    Object.entries(methods)
      .filter(([, op]) => op.requestBody?.content['application/json'])
      .map(([method]): [string, string] => [method.toUpperCase(), path]),
  );
}
const memberRoutes = jsonBodyRoutes('openapi.json');
const adminRoutes = jsonBodyRoutes('admin-openapi.json');

const fill = (path: string) =>
  path
    .replace('{type}', 'marketing')
    .replace('{moment}', 'freeze_intro')
    .replace(/\{[^}]+\}/g, ID);

/** A body sent in pieces, and a count of the pieces the server took. */
function streamed(bytes: number) {
  const piece = new TextEncoder().encode('a'.repeat(16 * 1024));
  const pieces = Math.ceil(bytes / piece.length);
  let taken = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (taken === pieces) return controller.close();
        taken += 1;
        controller.enqueue(piece);
      },
    },
    // Nothing is made before the server asks for it.
    { highWaterMark: 0 },
  );
  return { body, taken: () => taken, pieces };
}

describe('member api', () => {
  let member: Awaited<ReturnType<typeof h.signIn>>;
  let token: string;
  beforeEach(async () => {
    member = await h.signIn(nextPhone());
    token = member.tokens.accessToken;
  });

  it.each(memberRoutes)(
    '%s %s refuses a body over the limit without reading it',
    async (method, path) => {
      const upload = streamed(TOO_BIG);
      const res = await h.app.request(fill(path), {
        method,
        headers: {
          'content-type': 'application/json',
          'content-length': String(TOO_BIG),
          authorization: `Bearer ${token}`,
          'idempotency-key': ID,
        },
        body: upload.body,
        duplex: 'half',
      } as RequestInit);
      const answer = (await res.json()) as { error: { code: string } };
      expect([res.status, answer.error.code]).toEqual(
        path === '/entries' ? [413, 'batch_too_large'] : [400, 'invalid_request'],
      );
      expect(upload.taken()).toBe(0);
    },
  );

  it.each([
    ['POST', '/auth/otp/send', 400],
    ['POST', '/goals', 400],
    ['POST', '/entries', 413],
  ])('%s %s stops reading a body with no declared length', async (method, path, status) => {
    const upload = streamed(8 * 1024 * 1024);
    const res = await h.app.request(path, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: upload.body,
      duplex: 'half',
    } as RequestInit);
    expect(res.status).toBe(status);
    expect(upload.taken()).toBeLessThan(upload.pieces / 10);
  });

  it('still takes a body just under the limit', async () => {
    const res = await h.call('PATCH', '/me', {
      token,
      body: { name: 'Asha', padding: 'a'.repeat(255 * 1024) },
    });
    expect(res.status).toBe(200);
  });

  describe('a list with one item too many', () => {
    const many = <T>(n: number, item: (i: number) => T) =>
      Array.from({ length: n }, (_, i) => item(i));

    it('POST /entries: 101 changes, so the phone halves the batch', async () => {
      const res = await h.call('POST', '/entries', {
        token,
        body: {
          deviceId: member.deviceId,
          clientTime: h.clock.now().toISOString(),
          outboxOldestAgeSec: 0,
          events: many(101, () => ev.create(h, expense(h, rs(1)))),
        },
      });
      expect([res.status, res.body.error.code]).toEqual([413, 'batch_too_large']);
    });

    it.each([
      [
        'POST',
        '/parser/corrections',
        () => ({
          corrections: many(21, () => ({ phrase: 'chai', category: 'food', engineVersion: '1' })),
        }),
      ],
      [
        'POST',
        `/statements/${ID}/apply`,
        () => ({
          bills: many(31, (i) => ({
            key: `k${i}`,
            name: 'Rent',
            amountPaise: rs(100),
            dayOfMonth: 5,
            category: 'rent',
          })),
          spends: [],
        }),
      ],
      [
        'POST',
        `/statements/${ID}/apply`,
        () => ({
          bills: [],
          spends: many(301, () => ({
            date: istDay(h.clock.now()),
            amountPaise: rs(100),
            category: 'food',
          })),
        }),
      ],
      [
        'PUT',
        '/categories/map',
        () => ({ remaps: many(101, () => ({ category: 'food', bucket: 'lifestyle' })) }),
      ],
    ])('%s %s', async (method, path, body) => {
      const res = await h.call(method, path, { token, body: body() });
      expect([res.status, res.body.error.code]).toEqual([400, 'invalid_request']);
    });

    it.each([
      ['/entries?limit=1001'],
      ['/coins/history?limit=101'],
      ['/plan/history?limit=101'],
      ['/cycles/2026-12-01/entries?limit=101'],
    ])('GET %s: a page over the maximum', async (path) => {
      const res = await h.call('GET', path, { token });
      expect([res.status, res.body.error.code]).toEqual([400, 'invalid_request']);
    });
  });
});

describe('admin api', () => {
  let staff: StaffIdentity;
  beforeEach(async () => {
    staff = await h.addStaff('admin');
  });

  it.each(adminRoutes)(
    '%s %s refuses a body over the limit without reading it',
    async (method, path) => {
      const upload = streamed(TOO_BIG);
      const res = await h.admin.request(fill(path), {
        method,
        headers: {
          'content-type': 'application/json',
          'content-length': String(TOO_BIG),
          [IAP_HEADER]: h.iap.assertion(staff, h.nowSeconds()),
          'idempotency-key': ID,
        },
        body: upload.body,
        duplex: 'half',
      } as RequestInit);
      const answer = (await res.json()) as { error: { code: string } };
      expect([res.status, answer.error.code]).toEqual([400, 'invalid_request']);
      expect(upload.taken()).toBe(0);
    },
  );

  it('stops reading a body with no declared length', async () => {
    const upload = streamed(8 * 1024 * 1024);
    const res = await h.admin.request('/admin/users/search', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [IAP_HEADER]: h.iap.assertion(staff, h.nowSeconds()),
      },
      body: upload.body,
      duplex: 'half',
    } as RequestInit);
    expect(res.status).toBe(400);
    expect(upload.taken()).toBeLessThan(upload.pieces / 10);
  });
});
