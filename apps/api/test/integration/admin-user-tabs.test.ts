import { listUserCoins, listUserReferrals } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { scoreLikeKeys, useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const at = (iso: string) => new Date(iso);

describe('A-02 GET /admin/users/{id}/coins', () => {
  async function seed() {
    const m = await h.signIn('+919876543210');
    const other = await h.signIn('+919812345678');
    const staffId = uuid();
    const rows = await h.db
      .insert(schema.coinLedger)
      .values([
        {
          userId: m.user.id,
          type: 'earn',
          reason: 'tracker_setup',
          coins: 50,
          on: '2026-12-01',
          expiresOn: '2027-12-01',
          createdAt: at('2026-12-01T04:00:00Z'),
        },
        {
          userId: m.user.id,
          type: 'spend',
          reason: 'streak_freeze',
          coins: -30,
          on: '2026-12-02',
          actor: 'user',
          createdAt: at('2026-12-02T04:00:00Z'),
        },
        {
          userId: m.user.id,
          type: 'earn',
          reason: 'support_adjustment',
          coins: 20,
          on: '2026-12-03',
          expiresOn: '2027-12-03',
          detail: 'support',
          actor: `staff:${staffId}`,
          createdAt: at('2026-12-03T04:00:00Z'),
        },
        {
          userId: other.user.id,
          type: 'earn',
          reason: 'first_goal',
          coins: 20,
          on: '2026-12-03',
          expiresOn: '2027-12-03',
        },
      ])
      .returning({ id: schema.coinLedger.id, reason: schema.coinLedger.reason });
    const id = (reason: string) => rows.find((r) => r.reason === reason)!.id;
    return { userId: m.user.id, id, staffId };
  }

  it("lists the user's ledger newest first, with who made each entry", async () => {
    const s = await seed();
    const viewer = await h.addStaff('viewer');

    const res = await h.adminCall('GET', `/admin/users/${s.userId}/coins`, { as: viewer });

    expectContract(res, listUserCoins, 200);
    expect(res.body.items).toEqual([
      {
        id: s.id('support_adjustment'),
        type: 'earn',
        reason: 'support_adjustment',
        coins: 20,
        on: '2026-12-03',
        expiresOn: '2027-12-03',
        detail: 'support',
        actor: `staff:${s.staffId}`,
        createdAt: '2026-12-03T04:00:00.000Z',
      },
      expect.objectContaining({ id: s.id('streak_freeze'), coins: -30, actor: 'user' }),
      expect.objectContaining({
        id: s.id('tracker_setup'),
        actor: 'system',
        expiresOn: '2027-12-01',
      }),
    ]);
    expect(res.body.nextCursor).toBeNull();
    expect(scoreLikeKeys(res.body)).toEqual([]);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('pages with an opaque cursor and refuses a cursor from elsewhere', async () => {
    const s = await seed();
    const viewer = await h.addStaff('viewer');
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res = await h.adminCall(
        'GET',
        `/admin/users/${s.userId}/coins?limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
        { as: viewer },
      );
      expectContract(res, listUserCoins, 200);
      seen.push(...res.body.items.map((e: { id: string }) => e.id));
      cursor = res.body.nextCursor;
    } while (cursor && seen.length < 10);
    expect(seen).toEqual([
      s.id('support_adjustment'),
      s.id('streak_freeze'),
      s.id('tracker_setup'),
    ]);

    const foreign = Buffer.from(JSON.stringify([uuid()])).toString('base64url');
    const bad = await h.adminCall('GET', `/admin/users/${s.userId}/coins?cursor=${foreign}`, {
      as: viewer,
    });
    expect(bad.status).toBe(400);
  });

  it('answers 404 for an unknown user', async () => {
    const viewer = await h.addStaff('viewer');
    expect((await h.adminCall('GET', `/admin/users/${uuid()}/coins`, { as: viewer })).status).toBe(
      404,
    );
  });
});

describe('A-02 GET /admin/users/{id}/referrals', () => {
  it("lists the user's referrals as referrer and as friend, newest first, without who the other person is", async () => {
    const a = await h.signIn('+919876543210');
    const b = await h.signIn('+919812345678');
    const c = await h.signIn('+919811111111');
    const [asFriend] = await h.db
      .insert(schema.referrals)
      .values({
        referrerId: c.user.id,
        friendId: a.user.id,
        attribution: 'typed',
        status: 'rewarded',
        createdAt: at('2026-12-01T04:00:00Z'),
      })
      .returning({ id: schema.referrals.id });
    const [asReferrer] = await h.db
      .insert(schema.referrals)
      .values({
        referrerId: a.user.id,
        friendId: b.user.id,
        attribution: 'link',
        status: 'pending_review',
        flags: ['attestation_failed'],
        createdAt: at('2026-12-03T04:00:00Z'),
      })
      .returning({ id: schema.referrals.id });
    const viewer = await h.addStaff('viewer');

    const res = await h.adminCall('GET', `/admin/users/${a.user.id}/referrals`, { as: viewer });

    expectContract(res, listUserReferrals, 200);
    expect(res.body.items).toEqual([
      {
        id: asReferrer!.id,
        side: 'referrer',
        status: 'pending_review',
        flags: ['attestation_failed'],
        createdAt: '2026-12-03T04:00:00.000Z',
      },
      {
        id: asFriend!.id,
        side: 'friend',
        status: 'rewarded',
        flags: [],
        createdAt: '2026-12-01T04:00:00.000Z',
      },
    ]);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(b.user.id);
    expect(text).not.toContain(c.user.id);
    expect(text).not.toContain('9812345678');

    const none = await h.adminCall('GET', `/admin/users/${b.user.id}/referrals`, { as: viewer });
    expect(none.body.items.map((r: { side: string }) => r.side)).toEqual(['friend']);
    expect(await h.auditRows()).toHaveLength(0);
  });

  it('answers 404 for an unknown user', async () => {
    const viewer = await h.addStaff('viewer');
    const res = await h.adminCall('GET', `/admin/users/${uuid()}/referrals`, { as: viewer });
    expect(res.status).toBe(404);
  });
});
