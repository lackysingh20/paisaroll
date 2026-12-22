import { retryPrivacyRequest } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useAdminHarness, type StaffIdentity } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const HOUR = 3_600_000;
const REASON = 'Ticket 6120: export not ready after 72 hours';

type NewRequest = typeof schema.privacyRequests.$inferInsert;

/** An export one hour past its limit, unless told otherwise. */
async function request(over: Partial<NewRequest> = {}) {
  const [row] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId: uuid(),
      kind: 'export',
      status: 'queued',
      dueAt: new Date(h.clock.now().getTime() - HOUR),
      ...over,
    })
    .returning();
  return row!;
}

async function stored(id: string) {
  const [row] = await h.db
    .select()
    .from(schema.privacyRequests)
    .where(eq(schema.privacyRequests.id, id));
  return row!;
}

function retry(as: StaffIdentity, id: string, body: unknown = { reason: REASON }) {
  return h.adminCall('POST', `/admin/privacy/requests/${id}/retry`, { as, body });
}

const audits = () => h.auditRows('privacy_request.retry');

describe('A-05 POST /admin/privacy/requests/{id}/retry (conflict log 88)', () => {
  it.each(['queued', 'processing'] as const)(
    'queues an overdue %s export again, keeps its due time, and audits it once',
    async (status) => {
      const r = await request({ status });
      const support = await h.addStaff('support');

      const res = await retry(support, r.id);

      expectContract(res, retryPrivacyRequest, 200);
      expect(res.body).toEqual({
        id: r.id,
        userId: r.userId,
        kind: 'export',
        status: 'queued',
        requestedAt: r.requestedAt.toISOString(),
        dueBy: r.dueAt.toISOString(),
        completedAt: null,
        downloadExpiresAt: null,
      });
      expect(await stored(r.id)).toEqual({ ...r, status: 'queued' });
      const rows = await audits();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        actorType: 'staff',
        actor: support.id,
        targetUserId: r.userId,
        reason: REASON,
      });
      expect(rows[0]!.details).toEqual({
        requestId: res.headers.get('x-request-id'),
        privacyRequestId: r.id,
        from: status,
      });
    },
  );

  it('lets an admin retry, and refuses a viewer without changing or auditing anything', async () => {
    const r = await request({ status: 'processing' });
    const refused = await retry(await h.addStaff('viewer'), r.id);
    expectContract(refused, retryPrivacyRequest, 403);
    expect(refused.body.error.code).toBe('forbidden');
    expect((await stored(r.id)).status).toBe('processing');
    expect(await audits()).toHaveLength(0);

    expect((await retry(await h.addStaff('admin'), r.id)).status).toBe(200);
    expect((await stored(r.id)).status).toBe('queued');
  });

  const later = () => new Date(h.clock.now().getTime() + HOUR);
  it.each<[string, () => Partial<NewRequest>]>([
    ['a queued export before its due time', () => ({ dueAt: later() })],
    ['a queued export exactly at its due time', () => ({ dueAt: h.clock.now() })],
    ['a processing export before its due time', () => ({ status: 'processing', dueAt: later() })],
    ['a ready export', () => ({ status: 'ready', downloadExpiresAt: later() })],
    ['an expired export', () => ({ status: 'expired' })],
    ['a scheduled deletion', () => ({ kind: 'delete', status: 'scheduled' })],
    ['a cancelled deletion', () => ({ kind: 'delete', status: 'cancelled' })],
    ['a completed deletion', () => ({ kind: 'delete', status: 'completed' })],
    ['a queued deletion', () => ({ kind: 'delete', status: 'queued' })],
  ])('refuses %s with 409, and writes nothing', async (_name, over) => {
    const r = await request(over());
    const res = await retry(await h.addStaff('support'), r.id);
    expectContract(res, retryPrivacyRequest, 409);
    expect(res.body.error.code).toBe('privacy_request_not_retryable');
    expect(await stored(r.id)).toEqual(r);
    expect(await audits()).toHaveLength(0);
  });

  it('is idempotent: a double click, at once or one after the other, audits one retry', async () => {
    const r = await request({ status: 'processing' });
    const support = await h.addStaff('support');

    const both = await Promise.all([retry(support, r.id), retry(support, r.id)]);
    const again = await retry(support, r.id);

    for (const res of [...both, again]) {
      expectContract(res, retryPrivacyRequest, 200);
      expect(res.body).toEqual(both[0].body);
    }
    expect((await stored(r.id)).status).toBe('queued');
    expect(await audits()).toHaveLength(1);
  });

  it('audits a later retry for another reason, by other staff, or of another request', async () => {
    const r = await request();
    const other = await request({ userId: r.userId });
    const support = await h.addStaff('support');
    await retry(support, r.id);

    await retry(support, r.id, { reason: 'Ticket 6120: still waiting the next day' });
    await retry(await h.addStaff('support'), r.id);
    await retry(support, other.id);

    expect(await audits()).toHaveLength(4);
  });

  it('audits the same retry again once the export has been picked up since', async () => {
    const r = await request({ status: 'processing' });
    const support = await h.addStaff('support');
    await retry(support, r.id);
    await h.db
      .update(schema.privacyRequests)
      .set({ status: 'processing' })
      .where(eq(schema.privacyRequests.id, r.id));

    expect((await retry(support, r.id)).body.status).toBe('queued');
    expect(await audits()).toHaveLength(2);
  });

  it('needs a reason and a request ID, and answers 404 for an unknown request', async () => {
    const r = await request();
    const support = await h.addStaff('support');
    for (const [id, body] of [
      [r.id, {}],
      [r.id, { reason: 'short' }],
      ['not-a-uuid', { reason: REASON }],
    ] as const) {
      const res = await retry(support, id, body);
      expectContract(res, retryPrivacyRequest, 400);
      expect(res.body.error.code).toBe('invalid_request');
    }
    const unknown = await retry(support, uuid());
    expectContract(unknown, retryPrivacyRequest, 404);
    expect(unknown.body.error.code).toBe('not_found');
    expect(await audits()).toHaveLength(0);
  });
});
