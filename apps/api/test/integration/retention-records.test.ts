import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/core/clock';
import { purgeKeptRecords } from '../../src/modules/privacy/purge';
import { useHarness } from '../support/harness';

// retention.md §3.1, the rows kept past their use (all PROPOSED there): inactive devices 90 days
// after last seen; webhook events after 90 days; export requests after 1 year and deletion
// requests after 3 years; the audit log after 3 years; consents 3 years after the account was
// deleted. A year here is 365 days.
const h = useHarness();
const ago = (days: number) => new Date(h.clock.now().getTime() - days * DAY_MS);

async function user(status: 'active' | 'deleted' = 'active', deletedDaysAgo?: number) {
  const { user: u } = await h.signIn(
    `+9198765${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`,
  );
  if (status === 'deleted') {
    await h.db
      .update(schema.users)
      .set({ status: 'deleted', deletedAt: ago(deletedDaysAgo!) })
      .where(eq(schema.users.id, u.id));
  }
  return u.id as string;
}

describe('retention of kept records (retention.md §3.1)', () => {
  it('deletes a device that is switched off and unseen for 90 days; keeps the rest', async () => {
    const id = await user();
    const device = (active: boolean, seen: number) => ({
      userId: id,
      installId: crypto.randomUUID(),
      platform: 'android' as const,
      appVersion: '1.0.0',
      active,
      lastSeenAt: ago(seen),
    });
    // The signed-in device stays active, though unseen for 200 days.
    await h.db
      .update(schema.devices)
      .set({ lastSeenAt: ago(200) })
      .where(eq(schema.devices.userId, id));
    await h.db.insert(schema.devices).values([device(false, 91), device(false, 89)]);
    const before = (await h.db.select().from(schema.devices)).length;

    const res = await purgeKeptRecords(h.deps);

    expect(res.devices).toBe(1);
    const left = await h.db.select().from(schema.devices);
    expect(left).toHaveLength(before - 1);
    expect(left.some((d) => !d.active && d.lastSeenAt < ago(90))).toBe(false);
  });

  it('deletes webhook events received more than 90 days ago', async () => {
    const event = (days: number) => ({
      provider: 'revenuecat',
      eventId: crypto.randomUUID(),
      receivedAt: ago(days),
    });
    await h.db.insert(schema.webhookEvents).values([event(91), event(89)]);

    const res = await purgeKeptRecords(h.deps);

    expect(res.webhookEvents).toBe(1);
    expect(await h.db.select().from(schema.webhookEvents)).toHaveLength(1);
  });

  it('deletes export requests after 1 year and deletion requests after 3 years', async () => {
    const id = await user();
    const request = (kind: 'export' | 'delete', days: number) => ({
      userId: id,
      kind,
      status: kind === 'export' ? ('expired' as const) : ('completed' as const),
      requestedAt: ago(days),
      dueAt: ago(days - 3),
    });
    await h.db
      .insert(schema.privacyRequests)
      .values([
        request('export', 366),
        request('export', 364),
        request('delete', 3 * 365 + 1),
        request('delete', 366),
      ]);

    const res = await purgeKeptRecords(h.deps);

    expect(res.privacyRequests).toBe(2);
    const left = await h.db.select().from(schema.privacyRequests);
    expect(left.map((r) => [r.kind, r.requestedAt]).sort()).toEqual(
      [
        ['delete', ago(366)],
        ['export', ago(364)],
      ].sort(),
    );
  });

  it('deletes audit rows older than 3 years', async () => {
    const row = (days: number) => ({
      at: ago(days),
      actorType: 'system' as const,
      actor: 'api',
      action: 'test.row',
    });
    await h.db.insert(schema.auditLog).values([row(3 * 365 + 1), row(3 * 365 - 1)]);

    const res = await purgeKeptRecords(h.deps);

    expect(res.auditLog).toBe(1);
    const left = await h.db.select().from(schema.auditLog);
    expect(left.map((r) => r.at)).toEqual([ago(3 * 365 - 1)]);
  });

  it("deletes a deleted account's consents 3 years after the deletion, and no one else's", async () => {
    const gone = await user('deleted', 3 * 365 + 1);
    const recent = await user('deleted', 3 * 365 - 1);
    const live = await user();
    const consent = (userId: string) => ({
      userId,
      type: 'marketing' as const,
      status: 'granted' as const,
      documentVersion: '1.0',
      createdAt: ago(4 * 365),
    });
    await h.db.insert(schema.consents).values([consent(gone), consent(recent), consent(live)]);
    const count = async (id: string) =>
      (await h.db.select().from(schema.consents).where(eq(schema.consents.userId, id))).length;
    const before = {
      gone: await count(gone),
      recent: await count(recent),
      live: await count(live),
    };

    const res = await purgeKeptRecords(h.deps);

    expect(res.consents).toBe(before.gone);
    expect(await count(gone)).toBe(0);
    expect(await count(recent)).toBe(before.recent);
    expect(await count(live)).toBe(before.live);
  });

  it('a second run deletes nothing', async () => {
    await h.db.insert(schema.webhookEvents).values({
      provider: 'revenuecat',
      eventId: crypto.randomUUID(),
      receivedAt: ago(100),
    });
    await purgeKeptRecords(h.deps);
    expect(await purgeKeptRecords(h.deps)).toEqual({
      devices: 0,
      webhookEvents: 0,
      privacyRequests: 0,
      auditLog: 0,
      consents: 0,
    });
  });
});
