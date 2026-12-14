import { getCoins } from '@paisaroll/contracts';
import { adjustCoins } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { istToday } from '../../src/modules/tracker';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';

const h = useAdminHarness();
const REASON = 'Ticket 5120: streak lost during the outage';

async function member(phone = '+919876543210') {
  return h.signIn(phone);
}

function adjust(
  as: { sub: string; email: string },
  body: { userId: string; coins: number; reasonCode?: string; reason?: string },
  key: string = uuid(),
) {
  return h.adminCall('POST', '/admin/coins/adjust', {
    as,
    headers: { 'idempotency-key': key },
    body: { reasonCode: 'goodwill', reason: REASON, ...body },
  });
}

async function ledger(userId: string) {
  return h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, userId));
}

describe('A-06 POST /admin/coins/adjust (WS-10 R-5, owner 2026-12-15)', () => {
  it('grants coins as an earn that expires 12 months later, and audits it', async () => {
    const m = await member();
    const admin = await h.addStaff('admin');
    const today = istToday(h.clock);

    const res = await adjust(admin, { userId: m.user.id, coins: 40 });

    expectContract(res, adjustCoins, 200);
    expect(res.body.coinBalance).toBe(40);
    const rows = await ledger(m.user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: res.body.ledgerEntryId,
      type: 'earn',
      reason: 'support_adjustment',
      coins: 40,
      on: today,
      expiresOn: '2027-12-06',
      detail: 'support',
      actor: `staff:${admin.id}`,
    });
    const audit = await h.auditRows('coins.adjust');
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actor: admin.id,
      targetUserId: m.user.id,
      reason: REASON,
      details: expect.objectContaining({
        reasonCode: 'goodwill',
        coins: 40,
        ledgerEntryId: res.body.ledgerEntryId,
      }),
    });
  });

  it('is outside the 200-a-day habit cap', async () => {
    const m = await member();
    const admin = await h.addStaff('admin');
    const res = await adjust(admin, { userId: m.user.id, coins: 500 });
    expectContract(res, adjustCoins, 200);
    expect(res.body.coinBalance).toBe(500);
  });

  it('removes from the oldest unexpired coins first', async () => {
    const m = await member();
    const admin = await h.addStaff('admin');
    await h.db.insert(schema.coinLedger).values([
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'tracker_setup',
        coins: 50,
        on: '2026-01-10',
        expiresOn: '2027-01-10',
        createdAt: new Date('2026-01-10T04:00:00Z'),
      },
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'referral',
        coins: 100,
        on: '2026-12-01',
        expiresOn: '2027-12-01',
        createdAt: new Date('2026-12-01T04:00:00Z'),
      },
    ]);

    const res = await adjust(admin, {
      userId: m.user.id,
      coins: -60,
      reasonCode: 'fraud_reversal',
    });

    expectContract(res, adjustCoins, 200);
    expect(res.body.coinBalance).toBe(90);
    const removal = (await ledger(m.user.id)).find((r) => r.id === res.body.ledgerEntryId);
    expect(removal).toMatchObject({
      type: 'spend',
      reason: 'support_adjustment',
      coins: -60,
      detail: 'support',
      actor: `staff:${admin.id}`,
    });
    // The older lot is used up, so the next coins to expire are 90 of the newer lot.
    const coins = await h.call('GET', '/coins', { token: m.tokens.accessToken });
    expectContract(coins, getCoins, 200);
    expect(coins.body.balance).toBe(90);
    expect(coins.body.nextExpiry).toEqual({ coins: 90, on: '2027-12-01' });
  });

  it('refuses a removal larger than the coins the member can spend (expired coins do not count)', async () => {
    const m = await member();
    const admin = await h.addStaff('admin');
    await h.db.insert(schema.coinLedger).values([
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'tracker_setup',
        coins: 50,
        on: '2025-01-01',
        expiresOn: '2026-01-01',
      },
      {
        userId: m.user.id,
        type: 'earn',
        reason: 'referral',
        coins: 30,
        on: '2026-12-01',
        expiresOn: '2027-12-01',
      },
    ]);

    const res = await adjust(admin, { userId: m.user.id, coins: -40 });

    expectContract(res, adjustCoins, 409);
    expect(res.body.error.code).toBe('insufficient_coins');
    expect(await ledger(m.user.id)).toHaveLength(2);
    expect(await h.auditRows('coins.adjust')).toEqual([]);
  });

  it('returns the first result on a retry with the same key, and moves coins once', async () => {
    const m = await member();
    const admin = await h.addStaff('admin');
    const key = uuid();

    const first = await adjust(admin, { userId: m.user.id, coins: 25 }, key);
    const again = await adjust(admin, { userId: m.user.id, coins: 25 }, key);

    expectContract(again, adjustCoins, 200);
    expect(again.body).toEqual(first.body);
    expect(await ledger(m.user.id)).toHaveLength(1);
    expect(await h.auditRows('coins.adjust')).toHaveLength(1);
  });

  it('answers 409 when the key is reused on another body', async () => {
    const m = await member();
    const other = await member('+919876500000');
    const admin = await h.addStaff('admin');
    const key = uuid();
    await adjust(admin, { userId: m.user.id, coins: 25 }, key);

    const moreCoins = await adjust(admin, { userId: m.user.id, coins: 26 }, key);
    const otherMember = await adjust(admin, { userId: other.user.id, coins: 25 }, key);
    const otherCode = await adjust(
      admin,
      { userId: m.user.id, coins: 25, reasonCode: 'bug_fix' },
      key,
    );

    for (const res of [moreCoins, otherMember, otherCode]) {
      expectContract(res, adjustCoins, 409);
      expect(res.body.error.code).toBe('idempotency_key_reused');
    }
    expect(await ledger(m.user.id)).toHaveLength(1);
    expect(await ledger(other.user.id)).toEqual([]);
  });

  it('is admin-only', async () => {
    const m = await member();
    for (const role of ['viewer', 'support'] as const) {
      const staff = await h.addStaff(role);
      const res = await adjust(staff, { userId: m.user.id, coins: 10 });
      expect(res.status, role).toBe(403);
      expect(res.body.error.code).toBe('forbidden');
    }
    expect(await ledger(m.user.id)).toEqual([]);
  });

  it('answers 404 for an unknown member', async () => {
    const admin = await h.addStaff('admin');
    const res = await adjust(admin, { userId: uuid(), coins: 10 });
    expectContract(res, adjustCoins, 404);
  });

  it('refuses zero coins and a missing Idempotency-Key', async () => {
    const m = await member();
    const admin = await h.addStaff('admin');
    const zero = await adjust(admin, { userId: m.user.id, coins: 0 });
    expect(zero.status).toBe(400);
    const noKey = await h.adminCall('POST', '/admin/coins/adjust', {
      as: admin,
      body: { userId: m.user.id, coins: 10, reasonCode: 'goodwill', reason: REASON },
    });
    expect(noKey.status).toBe(400);
    expect(await ledger(m.user.id)).toEqual([]);
  });
});
