import { getCoins } from '@paisaroll/contracts';
import { adjustCoins } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { lockUser } from '../../src/modules/tracker';
import { useAdminHarness } from '../support/admin-harness';
import { expectContract } from '../support/harness';

/**
 * A-06 coin adjustments (PRD §13.6): how much, when, what the audit row says, and two staff at once.
 * What an adjustment is and who may make one is admin-coins.test.ts.
 */
const h = useAdminHarness();
const REASON = 'Ticket 5120: streak lost during the outage';
const MOST = 2_147_483_647; // the largest whole number the database column holds

async function setup() {
  const m = await h.signIn('+919876543210');
  const staff = await h.addStaff('admin');
  const adjust = (
    coins: unknown,
    extra: Record<string, unknown> = {},
    key: string = randomUUID(),
  ) =>
    h.adminCall('POST', '/admin/coins/adjust', {
      as: staff,
      headers: { 'idempotency-key': key },
      body: { userId: m.user.id, coins, reasonCode: 'goodwill', reason: REASON, ...extra },
    });
  const ledger = () =>
    h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, m.user.id));
  const seen = async () => {
    const res = await h.call('GET', '/coins', { token: m.tokens.accessToken });
    expectContract(res, getCoins, 200);
    return res.body.balance as number;
  };
  return { id: m.user.id, staff, adjust, ledger, seen };
}

describe('how much', () => {
  it.each([
    ['zero', 0, {}],
    ['part of a coin', 1.5, {}],
    ['a number in words', '10', {}],
    ['one past the most', MOST + 1, {}],
    ['one past the most, removed', -MOST - 1, {}],
    ['no reason', 10, { reason: '' }],
    ['a reason code that is not on the list', 10, { reasonCode: 'birthday' }],
    ['a field it does not know', 10, { expiresOn: '2030-01-01' }],
  ])('%s is refused with a 400: no coins, no audit row', async (_, coins, extra) => {
    const { adjust, ledger } = await setup();
    const res = await adjust(coins, extra);
    expectContract(res, adjustCoins, 400);
    expect(await ledger()).toEqual([]);
    expect(await h.auditRows('coins.adjust')).toEqual([]);
  });

  it('the member can go to exactly zero, and not one coin below', async () => {
    const { adjust, seen } = await setup();
    await adjust(10);
    const tooMany = await adjust(-11);
    expectContract(tooMany, adjustCoins, 409);
    expect(tooMany.body.error.code).toBe('insufficient_coins');
    const all = await adjust(-10);
    expectContract(all, adjustCoins, 200);
    expect(all.body.coinBalance).toBe(0);
    expect(await seen()).toBe(0);
    expect((await adjust(-1)).status).toBe(409);
  });

  it('the most, twice: added up correctly for staff and member', async () => {
    const { adjust, seen } = await setup();
    expect((await adjust(MOST)).status).toBe(200);
    const res = await adjust(MOST);
    expectContract(res, adjustCoins, 200);
    expect(res.body.coinBalance).toBe(2 * MOST);
    expect(await seen()).toBe(2 * MOST);
  });
});

describe('when: IST days', () => {
  it.each([
    ['2027-12-31T23:59:59.999+05:30', '2027-12-31', '2028-12-31'],
    ['2028-01-01T00:00+05:30', '2028-01-01', '2029-01-01'], // still 31 December in UTC
    ['2028-02-29T10:00+05:30', '2028-02-29', '2029-02-28'],
  ])('coins granted at %s are dated %s and expire on %s', async (at, on, expiresOn) => {
    const { adjust, ledger } = await setup();
    h.clock.set(new Date(at).toISOString());
    expect((await adjust(10)).status).toBe(200);
    expect(await ledger()).toMatchObject([{ on, expiresOn }]);
  });
});

describe('the audit row', () => {
  it.each(['goodwill', 'bug_fix', 'fraud_reversal', 'other'])(
    'says who, whom, how much and why (%s), for a grant and a removal',
    async (reasonCode) => {
      const { id, staff, adjust, ledger } = await setup();
      const given = await adjust(30, { reasonCode });
      h.clock.advance(1_000);
      const taken = await adjust(-20, { reasonCode, reason: 'Ticket 5121: given twice' });
      expect((await ledger()).map((r) => r.coins).sort((a, b) => a - b)).toEqual([-20, 30]);
      const rows = (await h.auditRows('coins.adjust')).sort((a, b) => +a.at - +b.at);
      const row = (coins: number, reason: string, res: typeof given) =>
        expect.objectContaining({
          actorType: 'staff',
          actor: staff.id,
          targetUserId: id,
          reason,
          details: {
            requestId: res.headers.get('x-request-id'),
            reasonCode,
            coins,
            ledgerEntryId: res.body.ledgerEntryId,
          },
        });
      expect(rows).toEqual([row(30, REASON, given), row(-20, 'Ticket 5121: given twice', taken)]);
    },
  );
});

describe('two at the same moment', () => {
  /** Holds the member's lock until every request is waiting for it, so that they truly overlap. */
  async function together<T>(userId: string, calls: (() => Promise<T>)[]): Promise<T[]> {
    const { running } = await h.db.transaction(async (tx) => {
      await lockUser(tx, userId);
      const running = calls.map((c) => c());
      await vi.waitFor(async () => {
        const { rows } = await h.pool.query<{ n: number }>(
          `select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`,
        );
        expect(rows[0]!.n).toBe(calls.length);
      }, 5_000);
      return { running };
    });
    return Promise.all(running);
  }

  it('two removals of the same coins: one goes through, the balance stays at zero', async () => {
    const { id, adjust, seen } = await setup();
    await adjust(50);
    const both = await together(id, [() => adjust(-50), () => adjust(-50)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await seen()).toBe(0);
    expect(await h.auditRows('coins.adjust')).toHaveLength(2); // the grant and one removal
  });

  it('one adjustment sent twice with its key moves coins once', async () => {
    const { id, adjust, ledger } = await setup();
    const key = randomUUID();
    const both = await together(id, [() => adjust(25, {}, key), () => adjust(25, {}, key)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both[0]!.body).toEqual(both[1]!.body);
    expect(await ledger()).toHaveLength(1);
    expect(await h.auditRows('coins.adjust')).toHaveLength(1);
  });
});
