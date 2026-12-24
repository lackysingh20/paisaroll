import { decideReferral, listReferralReviews } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { scoreLikeKeys, useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const REASON = 'Ticket 7710: checked the device history by hand';

/** A referrer and a friend, both signed up, and the friend's referral row. */
async function referral(
  status: (typeof schema.referralStatus.enumValues)[number] = 'pending_review',
  options: {
    flags?: string[];
    createdAt?: Date;
    referrerPhone?: string;
    friendPhone?: string;
  } = {},
) {
  const referrer = await h.signIn(options.referrerPhone ?? '+919876543210');
  const friend = await h.signIn(options.friendPhone ?? '+919812345678');
  const [row] = await h.db
    .insert(schema.referrals)
    .values({
      referrerId: referrer.user.id,
      friendId: friend.user.id,
      attribution: 'typed',
      status,
      flags: options.flags ?? ['attestation_failed'],
      ...(options.createdAt ? { createdAt: options.createdAt } : {}),
    })
    .returning();
  return { referrer: referrer.user.id, friend: friend.user.id, id: row!.id };
}

/** `n` referral rewards already paid to the referrer this month. */
async function rewardsThisMonth(userId: string, n: number) {
  if (n === 0) return;
  await h.db.insert(schema.coinLedger).values(
    Array.from({ length: n }, (_, i) => ({
      userId,
      type: 'earn' as const,
      reason: 'referral' as const,
      coins: 100,
      on: '2026-12-02',
      expiresOn: '2027-12-02',
      ref: uuid(),
      awardKey: `referral:seed-${i}`,
      createdAt: new Date(Date.parse('2026-12-02T04:00:00Z') + i * 1000),
    })),
  );
}

async function referralEarns(userId: string) {
  const rows = await h.db
    .select()
    .from(schema.coinLedger)
    .where(eq(schema.coinLedger.userId, userId));
  return rows.filter((r) => r.reason === 'referral');
}

function decide(
  as: { sub: string; email: string },
  id: string,
  body: { decision?: string; reason?: string },
) {
  return h.adminCall('POST', `/admin/referrals/${id}/decision`, {
    as,
    body: { decision: 'approve', reason: REASON, ...body },
  });
}

function noPersonalData(value: unknown) {
  const text = JSON.stringify(value);
  expect(text).not.toContain('9876543210');
  expect(text).not.toContain('9812345678');
}

describe('A-07 GET /admin/referrals/review', () => {
  it('lists held referrals oldest first, with their signals and the month count', async () => {
    const older = await referral('pending_review', {
      flags: ['attestation_failed', 'setup_incomplete'],
      createdAt: new Date('2026-12-01T04:00:00Z'),
    });
    await rewardsThisMonth(older.referrer, 2);
    const newer = await referral('pending_review', {
      createdAt: new Date('2026-12-03T04:00:00Z'),
      referrerPhone: '+919811111111',
      friendPhone: '+919822222222',
    });
    await referral('rewarded', { referrerPhone: '+919833333333', friendPhone: '+919844444444' });
    const viewer = await h.addStaff('viewer');

    const res = await h.adminCall('GET', '/admin/referrals/review', { as: viewer });

    expectContract(res, listReferralReviews, 200);
    expect(res.body.items).toEqual([
      {
        id: older.id,
        referrerId: older.referrer,
        friendId: older.friend,
        status: 'pending_review',
        flags: ['attestation_failed', 'setup_incomplete'],
        referrerMonthCount: 2,
        createdAt: '2026-12-01T04:00:00.000Z',
      },
      expect.objectContaining({ id: newer.id, referrerMonthCount: 0 }),
    ]);
    expect(res.body.nextCursor).toBeNull();
    expect(scoreLikeKeys(res.body)).toEqual([]);
    noPersonalData(res.body);
  });

  it('pages with an opaque cursor and refuses a forged one', async () => {
    const a = await referral('pending_review', { createdAt: new Date('2026-12-01T04:00:00Z') });
    const b = await referral('pending_review', {
      createdAt: new Date('2026-12-02T04:00:00Z'),
      referrerPhone: '+919811111111',
      friendPhone: '+919822222222',
    });
    const viewer = await h.addStaff('viewer');

    const first = await h.adminCall('GET', '/admin/referrals/review?limit=1', { as: viewer });
    expectContract(first, listReferralReviews, 200);
    expect(first.body.items.map((r: { id: string }) => r.id)).toEqual([a.id]);
    const second = await h.adminCall(
      'GET',
      `/admin/referrals/review?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`,
      { as: viewer },
    );
    expect(second.body.items.map((r: { id: string }) => r.id)).toEqual([b.id]);
    expect(second.body.nextCursor).toBeNull();

    const forged = Buffer.from(JSON.stringify(["x'; drop table referrals;--", 'y'])).toString(
      'base64url',
    );
    const bad = await h.adminCall('GET', `/admin/referrals/review?cursor=${forged}`, {
      as: viewer,
    });
    expect(bad.status).toBe(400);
  });

  it('is not audited (reads are not audited)', async () => {
    await referral();
    const viewer = await h.addStaff('viewer');
    await h.adminCall('GET', '/admin/referrals/review', { as: viewer });
    expect(await h.auditRows()).toHaveLength(0);
  });
});

describe('A-07 POST /admin/referrals/{id}/decision', () => {
  it('approves through the referral module: 100 coins to the referrer and one audit row', async () => {
    const r = await referral();
    const support = await h.addStaff('support');

    const res = await decide(support, r.id, { decision: 'approve' });

    expectContract(res, decideReferral, 200);
    expect(res.body).toEqual({
      id: r.id,
      referrerId: r.referrer,
      friendId: r.friend,
      status: 'rewarded',
      flags: ['attestation_failed'],
      referrerMonthCount: 1,
      createdAt: expect.any(String),
    });
    const earns = await referralEarns(r.referrer);
    expect(earns).toHaveLength(1);
    expect(earns[0]).toMatchObject({ coins: 100, ref: r.id });
    const [row] = await h.db.select().from(schema.referrals).where(eq(schema.referrals.id, r.id));
    expect(row).toMatchObject({ reviewedBy: `staff:${support.id}`, reviewReason: REASON });

    const audit = await h.auditRows('referral.decide');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorType: 'staff',
      actor: support.id,
      targetUserId: r.referrer,
      reason: REASON,
      details: {
        requestId: res.headers.get('x-request-id'),
        referralId: r.id,
        friendId: r.friend,
        decision: 'approve',
        status: 'rewarded',
      },
    });
    noPersonalData(res.body);
    noPersonalData(audit);
    expect(scoreLikeKeys(res.body)).toEqual([]);
  });

  it('approves without coins when the month already has 5 rewards (monthly cap)', async () => {
    const r = await referral();
    await rewardsThisMonth(r.referrer, 5);
    const support = await h.addStaff('support');

    const res = await decide(support, r.id, { decision: 'approve' });

    expectContract(res, decideReferral, 200);
    expect(res.body.status).toBe('approved');
    expect(res.body.flags).toEqual(['attestation_failed', 'monthly_cap']);
    expect(res.body.referrerMonthCount).toBe(5);
    expect(await referralEarns(r.referrer)).toHaveLength(5);
    expect(await h.auditRows('referral.decide')).toHaveLength(1);
  });

  it('lets support reject, but only an admin approve (decision J5)', async () => {
    const r = await referral();
    const support = await h.addStaff('support');

    const refused = await decide(support, r.id, { decision: 'approve' });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('forbidden');
    const [row] = await h.db.select().from(schema.referrals).where(eq(schema.referrals.id, r.id));
    expect(row).toMatchObject({ status: 'pending_review', reviewedBy: null });
    expect(await referralEarns(r.referrer)).toHaveLength(0);
    expect(await h.auditRows('referral.decide')).toHaveLength(0);

    expect((await decide(support, r.id, { decision: 'reject' })).status).toBe(200);
  });

  it('rejects with a reason and pays nothing', async () => {
    const r = await referral();
    const admin = await h.addStaff('admin');

    const res = await decide(admin, r.id, { decision: 'reject' });

    expectContract(res, decideReferral, 200);
    expect(res.body.status).toBe('rejected');
    expect(await referralEarns(r.referrer)).toHaveLength(0);
    const audit = await h.auditRows('referral.decide');
    expect(audit).toHaveLength(1);
    expect(audit[0]!.details).toMatchObject({ decision: 'reject', status: 'rejected' });
  });

  it('needs a reason of at least 10 characters, and writes nothing without one', async () => {
    const r = await referral();
    const support = await h.addStaff('support');
    for (const body of [{ reason: undefined }, { reason: 'too short' }, { decision: 'maybe' }]) {
      const res = await h.adminCall('POST', `/admin/referrals/${r.id}/decision`, {
        as: support,
        body: { decision: 'reject', reason: REASON, ...body },
      });
      expect(res.status).toBe(400);
    }
    const [row] = await h.db.select().from(schema.referrals).where(eq(schema.referrals.id, r.id));
    expect(row!.status).toBe('pending_review');
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('answers 409 referral_not_pending once decided, and writes nothing', async () => {
    const r = await referral();
    const support = await h.addStaff('support');
    expect((await decide(support, r.id, { decision: 'reject' })).status).toBe(200);

    const again = await decide(support, r.id, { decision: 'approve' });

    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('referral_not_pending');
    expect(await referralEarns(r.referrer)).toHaveLength(0);
    expect(await h.auditRows('referral.decide')).toHaveLength(1);
  });

  it('answers 404 for an unknown referral and writes nothing', async () => {
    const support = await h.addStaff('support');
    const res = await decide(support, uuid(), {});
    expect(res.status).toBe(404);
    expect(await h.auditRows()).toHaveLength(0);
  });
});
