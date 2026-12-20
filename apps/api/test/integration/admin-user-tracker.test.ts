import { getUserTracker, listUserNotifications } from '@paisaroll/contracts/admin';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { scoreLikeKeys, useAdminHarness } from '../support/admin-harness';
import { expectContract, uuid } from '../support/harness';
import { ev, expense, insertEntry, newUser, push, rs, setUpTracker } from './domain/helpers';

const h = useAdminHarness();

async function asViewer(path: string) {
  const viewer = await h.addStaff('viewer');
  return h.adminCall('GET', path, { as: viewer });
}

describe('A-02 GET /admin/users/{id}/tracker', () => {
  it('is empty before tracker setup', async () => {
    const u = await newUser(h);
    const res = await asViewer(`/admin/users/${u.id}/tracker`);
    expectContract(res, getUserTracker, 200);
    expect(res.body).toEqual({
      cycleStart: null,
      cycleEnd: null,
      lastSyncAt: null,
      entryCounts: { total: 0, last30Days: 0 },
      balanceUpdatedAt: null,
      balanceOutdated: null,
      streak: { current: 0, best: 0 },
      lastEntryOn: null,
    });
  });

  it('shows the cycle, freshness, streak, last entry and counts, and no amounts', async () => {
    const u = await newUser(h);
    expect((await setUpTracker(u, { salaryPaise: rs(40_000) })).status).toBe(200);
    const setUpAt = h.clock.now().toISOString();

    // Two spends through sync today (they set lastSyncAt), one from 40 days ago, one deleted.
    h.clock.advance(60_000);
    const pushed = await push(h, u, [
      ev.create(h, expense(h, rs(123))),
      ev.create(h, expense(h, rs(77))),
    ]);
    expect(pushed.status).toBe(200);
    const syncedAt = h.clock.now().toISOString();
    await insertEntry(h, u.id, { amountPaise: rs(999), entryDate: '2026-10-27' });
    const gone = await insertEntry(h, u.id, { amountPaise: rs(5), entryDate: '2026-12-06' });
    await h.db.update(schema.entries).set({ deleted: true }).where(eq(schema.entries.id, gone.id));
    // The push made the streak row; the nightly close keeps it. Set it to a known state.
    await h.db
      .update(schema.streaks)
      .set({ current: 4, best: 9 })
      .where(eq(schema.streaks.userId, u.id));

    const res = await asViewer(`/admin/users/${u.id}/tracker`);
    expectContract(res, getUserTracker, 200);
    expect(res.body).toEqual({
      cycleStart: '2026-12-01',
      cycleEnd: '2026-12-31',
      lastSyncAt: syncedAt,
      entryCounts: { total: 3, last30Days: 2 },
      balanceUpdatedAt: setUpAt,
      balanceOutdated: null,
      streak: { current: 4, best: 9 },
      lastEntryOn: '2026-12-06',
    });
    expect(scoreLikeKeys(res.body)).toEqual([]);
    const text = JSON.stringify(res.body);
    for (const amount of ['4000000', '5000000', '12300', '7700', '99900']) {
      expect(text).not.toContain(amount);
    }
  });

  it('says why the balance is outdated, as the app does', async () => {
    const u = await newUser(h);
    await setUpTracker(u, { salaryPaise: rs(40_000) });
    h.clock.advance(20 * 24 * 3_600_000); // no balance update for 20 days
    const res = await asViewer(`/admin/users/${u.id}/tracker`);
    expectContract(res, getUserTracker, 200);
    expect(res.body.balanceOutdated).toBe('stale');
  });

  it('answers 404 for an unknown user', async () => {
    const res = await asViewer(`/admin/users/${uuid()}/tracker`);
    expectContract(res, getUserTracker, 404);
  });
});

describe('A-02 GET /admin/users/{id}/notifications', () => {
  async function seed() {
    const u = await newUser(h);
    const other = await newUser(h);
    const at = (iso: string) => new Date(iso);
    const rows = await h.db
      .insert(schema.notifications)
      .values([
        {
          userId: u.id,
          kind: 'N01',
          channel: 'push',
          dedupeKey: 'N01:2026-12-04',
          status: 'sent',
          scheduledFor: at('2026-12-04T15:30:00Z'),
          sentAt: at('2026-12-04T15:30:05Z'),
          createdAt: at('2026-12-04T01:00:00Z'),
        },
        {
          userId: u.id,
          kind: 'N07',
          channel: 'push',
          dedupeKey: 'N07:bill:2026-12-05',
          status: 'skipped',
          scheduledFor: at('2026-12-05T03:30:00Z'),
          skipReason: 'quiet_hours',
          createdAt: at('2026-12-05T01:00:00Z'),
        },
        {
          userId: u.id,
          kind: 'N05',
          channel: 'sms',
          dedupeKey: 'N05:2026-12-06',
          status: 'scheduled',
          scheduledFor: at('2026-12-06T02:30:00Z'),
          createdAt: at('2026-12-06T01:00:00Z'),
        },
        {
          userId: other.id,
          kind: 'N01',
          channel: 'push',
          dedupeKey: 'N01:2026-12-04',
          status: 'sent',
          scheduledFor: at('2026-12-04T15:30:00Z'),
          createdAt: at('2026-12-04T01:00:00Z'),
        },
      ])
      .returning({ id: schema.notifications.id, kind: schema.notifications.kind });
    return { userId: u.id, id: (kind: string) => rows.find((r) => r.kind === kind)!.id };
  }

  it('lists the user’s notifications newest first, with no message text', async () => {
    const { userId, id } = await seed();
    const res = await asViewer(`/admin/users/${userId}/notifications`);
    expectContract(res, listUserNotifications, 200);
    expect(res.body).toEqual({
      items: [
        {
          id: id('N05'),
          kind: 'N05',
          channel: 'sms',
          status: 'scheduled',
          createdAt: '2026-12-06T01:00:00.000Z',
          scheduledFor: '2026-12-06T02:30:00.000Z',
          sentAt: null,
          skipReason: null,
        },
        {
          id: id('N07'),
          kind: 'N07',
          channel: 'push',
          status: 'skipped',
          createdAt: '2026-12-05T01:00:00.000Z',
          scheduledFor: '2026-12-05T03:30:00.000Z',
          sentAt: null,
          skipReason: 'quiet_hours',
        },
        {
          id: id('N01'),
          kind: 'N01',
          channel: 'push',
          status: 'sent',
          createdAt: '2026-12-04T01:00:00.000Z',
          scheduledFor: '2026-12-04T15:30:00.000Z',
          sentAt: '2026-12-04T15:30:05.000Z',
          skipReason: null,
        },
      ],
      nextCursor: null,
    });
    expect(JSON.stringify(res.body)).not.toContain('dedupe');
  });

  it('pages by cursor, and refuses a forged one', async () => {
    const { userId, id } = await seed();
    const first = await asViewer(`/admin/users/${userId}/notifications?limit=2`);
    expectContract(first, listUserNotifications, 200);
    expect(first.body.items.map((i: { id: string }) => i.id)).toEqual([id('N05'), id('N07')]);
    const next = await asViewer(
      `/admin/users/${userId}/notifications?limit=2&cursor=${first.body.nextCursor}`,
    );
    expect(next.body).toEqual({
      items: [expect.objectContaining({ id: id('N01') })],
      nextCursor: null,
    });

    const forged = Buffer.from(JSON.stringify(["'; drop table x", 'x'])).toString('base64url');
    const bad = await asViewer(`/admin/users/${userId}/notifications?cursor=${forged}`);
    expectContract(bad, listUserNotifications, 400);
  });

  it('answers 404 for an unknown user', async () => {
    const res = await asViewer(`/admin/users/${uuid()}/notifications`);
    expectContract(res, listUserNotifications, 404);
  });

  it('is not audited', async () => {
    const { userId } = await seed();
    await asViewer(`/admin/users/${userId}/notifications`);
    await asViewer(`/admin/users/${userId}/tracker`);
    expect(await h.auditRows()).toHaveLength(0);
  });
});
