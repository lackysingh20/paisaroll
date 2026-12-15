import { addPrivacyNote, getUser, listPrivacyNotes } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useAdminHarness } from '../support/admin-harness';
import { DOC_VERSION, expectContract, REQUIRED_CONSENTS, uuid } from '../support/harness';

const h = useAdminHarness();
const PHONE = '+919876543210';
const REASON = 'User asked on WhatsApp to stop marketing messages';

async function request(userId = uuid()) {
  const [row] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId,
      kind: 'export',
      status: 'queued',
      dueAt: new Date('2026-12-09T04:30:00Z'),
    })
    .returning({ id: schema.privacyRequests.id });
  return { id: row!.id, userId };
}

function addNote(as: { sub: string; email: string }, id: string, note: string) {
  return h.adminCall('POST', `/admin/privacy/requests/${id}/notes`, { as, body: { note } });
}

describe('A-05 privacy request notes (PROPOSED: stored as audit rows, open question 7)', () => {
  it('adds a note as one audit row and lists notes oldest first', async () => {
    const r = await request();
    const other = await request();
    const support = await h.addStaff('support');

    const first = await addNote(support, r.id, 'Export stuck: asked the on-call engineer');
    expectContract(first, addPrivacyNote, 201);
    expect(first.body).toEqual({
      id: expect.any(String),
      at: h.clock.now().toISOString(),
      actor: `staff:${support.id}`,
      note: 'Export stuck: asked the on-call engineer',
    });
    h.clock.advance(60_000);
    await addNote(support, r.id, 'Engineer re-ran the job');
    await addNote(support, other.id, 'A note on another request');

    const res = await h.adminCall('GET', `/admin/privacy/requests/${r.id}/notes`, {
      as: support,
    });
    expectContract(res, listPrivacyNotes, 200);
    expect(res.body.items.map((n: { note: string }) => n.note)).toEqual([
      'Export stuck: asked the on-call engineer',
      'Engineer re-ran the job',
    ]);

    const audit = await h.auditRows('privacy_request.note');
    expect(audit).toHaveLength(3);
    expect(audit.find((a) => a.id === first.body.id)).toMatchObject({
      actorType: 'staff',
      actor: support.id,
      targetUserId: r.userId,
      reason: 'Export stuck: asked the on-call engineer',
      details: { requestId: first.headers.get('x-request-id'), privacyRequestId: r.id },
    });
  });

  it('answers 404 for an unknown request, and writes nothing', async () => {
    const support = await h.addStaff('support');
    const id = uuid();
    expect((await addNote(support, id, 'Hello')).status).toBe(404);
    expect(
      (await h.adminCall('GET', `/admin/privacy/requests/${id}/notes`, { as: support })).status,
    ).toBe(404);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('needs a note of 1 to 1,000 characters', async () => {
    const r = await request();
    const support = await h.addStaff('support');
    expect((await addNote(support, r.id, '')).status).toBe(400);
    expect((await addNote(support, r.id, 'x'.repeat(1001))).status).toBe(400);
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('A-05 POST /admin/users/{id}/consents/{type}/withdraw (consents §6, §8)', () => {
  async function member() {
    return h.signIn(PHONE, {
      consents: [...REQUIRED_CONSENTS, { type: 'marketing', documentVersion: DOC_VERSION }],
    });
  }

  function withdraw(
    as: { sub: string; email: string },
    userId: string,
    type: string,
    body: Record<string, unknown> = {},
  ) {
    return h.adminCall('POST', `/admin/users/${userId}/consents/${type}/withdraw`, {
      as,
      body: { reason: REASON, ticketRef: 'WA-2291', ...body },
    });
  }

  async function ledger(userId: string, type: 'marketing' | 'terms_privacy' | 'account_updates') {
    return h.db
      .select()
      .from(schema.consents)
      .where(and(eq(schema.consents.userId, userId), eq(schema.consents.type, type)));
  }

  it('records the withdrawal with the staff actor and the admin surface, plus one audit row', async () => {
    const m = await member();
    const support = await h.addStaff('support');

    const res = await withdraw(support, m.user.id, 'marketing');

    expect(res.status).toBe(204);
    const rows = await ledger(m.user.id, 'marketing');
    expect(rows).toHaveLength(2);
    const added = rows.find((r) => r.status === 'withdrawn');
    expect(added).toMatchObject({
      documentVersion: DOC_VERSION,
      locale: 'en',
      actor: `staff:${support.id}`,
      surface: 'admin',
      requestId: res.headers.get('x-request-id'),
      installId: null,
      ip: null,
    });
    const audit = await h.auditRows('consent.withdraw');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actor: support.id,
      targetUserId: m.user.id,
      reason: REASON,
      details: {
        requestId: res.headers.get('x-request-id'),
        type: 'marketing',
        ticketRef: 'WA-2291',
        consentId: added!.id,
      },
    });
    expect(JSON.stringify(audit)).not.toContain('9876543210');

    const detail = await h.adminCall('GET', `/admin/users/${m.user.id}`, { as: support });
    expectContract(detail, getUser, 200);
    expect(detail.body.consents.find((c: { type: string }) => c.type === 'marketing').status).toBe(
      'withdrawn',
    );
  });

  it('refuses the two consents that end only with account deletion, and writes nothing', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    for (const type of ['terms_privacy', 'account_updates'] as const) {
      const res = await withdraw(support, m.user.id, type);
      expect(res.status, type).toBe(409);
      expect(res.body.error.code).toBe('consent_not_changeable');
      expect((await ledger(m.user.id, type)).map((r) => r.status)).toEqual(['granted']);
    }
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('refuses what the app refuses: statement processing, and Phase 2 types while off', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    for (const type of ['statement_processing', 'credit_bureau', 'lender_sharing']) {
      const res = await withdraw(support, m.user.id, type);
      expect(res.status, type).toBe(409);
      expect(res.body.error.code).toBe('consent_not_changeable');
    }
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('needs a reason and a ticket reference', async () => {
    const m = await member();
    const support = await h.addStaff('support');
    expect((await withdraw(support, m.user.id, 'marketing', { ticketRef: '' })).status).toBe(400);
    expect((await withdraw(support, m.user.id, 'marketing', { reason: 'short' })).status).toBe(400);
    expect((await ledger(m.user.id, 'marketing')).map((r) => r.status)).toEqual(['granted']);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('answers 404 for an unknown user, and writes nothing', async () => {
    const support = await h.addStaff('support');
    expect((await withdraw(support, uuid(), 'marketing')).status).toBe(404);
    expect(await h.auditRows()).toHaveLength(0);
  });
});
