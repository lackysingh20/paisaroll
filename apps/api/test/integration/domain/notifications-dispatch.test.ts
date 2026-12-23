import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import {
  checkReceipts,
  dispatchDue,
  scheduleNotification,
  type Kind,
} from '../../../src/modules/notifications';
import { PUSH_COPY } from '../../../src/modules/notifications/catalogue';
import { TestPushSender, type PushSender } from '../../../src/modules/notifications/push';
import { cancelDeletion, requestDeletion } from '../../../src/modules/privacy';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser, type User } from './helpers';

/** Every push kind has copy now (N15 since ws6/server-followups), so N15 is made copy-less here. */
function withoutN15Copy() {
  const saved = PUSH_COPY.N15;
  delete PUSH_COPY.N15;
  onTestFinished(() => {
    PUSH_COPY.N15 = saved;
  });
}

const h = useHarness();
const sms = h.deps.smsSender as TestSmsSender;
let push: TestPushSender;
beforeEach(() => {
  sms.sent.length = 0;
  push = new TestPushSender('test');
});

/** An IST wall-clock time, as the harness clock's UTC instant. */
const ist = (date: string, time: string) => `${date}T${time}:00.000+05:30`;
const at = (date: string, time: string) => h.clock.set(new Date(ist(date, time)).toISOString());

const deps = (sender: PushSender = push) => ({
  ...buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    smsSender: sms,
  }),
  push: sender,
});
const run = (sender?: PushSender) => dispatchDue(deps(sender));

let tokens = 0;
/** A user who said yes to reminders, with a push token on the active device. */
async function reachable(opts: { consent?: boolean } = {}) {
  const u = await newUser(h);
  if (opts.consent !== false) {
    const res = await u.as('PUT', '/consents/reminders', {
      status: 'granted',
      documentVersion: DOC_VERSION,
    });
    expect(res.status).toBe(200);
  }
  tokens += 1;
  const token = `ExponentPushToken[u${tokens}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  return { ...u, token };
}

let keys = 0;
async function plan(u: Pick<User, 'id'>, kind: Kind, when = h.clock.now(), dedupeKey?: string) {
  keys += 1;
  const row = await scheduleNotification(h.db, {
    userId: u.id,
    kind,
    dedupeKey: dedupeKey ?? `${kind}:target-${keys}`,
    scheduledFor: when,
    at: h.clock.now(),
  });
  return row!;
}

const rowsOf = (u: Pick<User, 'id'>) =>
  h.db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, u.id))
    .orderBy(schema.notifications.createdAt, schema.notifications.dedupeKey);
const rowById = async (id: string) =>
  (await h.db.select().from(schema.notifications).where(eq(schema.notifications.id, id)))[0]!;
const tokenOf = async (u: Pick<User, 'id'>) =>
  (
    await h.db
      .select({ token: schema.devices.expoPushToken, id: schema.devices.id })
      .from(schema.devices)
      .where(and(eq(schema.devices.userId, u.id), eq(schema.devices.active, true)))
  )[0]!;

describe('notifications-dispatch: sending (notifications §4)', () => {
  it('pushes a due message to the active device once, however often it runs', async () => {
    const u = await reachable();
    const row = await plan(u, 'N18');
    const later = await plan(u, 'N19', new Date(h.clock.now().getTime() + 60_000));

    expect(await run()).toMatchObject({ sent: 1, failed: 0 });
    expect(await run()).toMatchObject({ sent: 0 });
    expect(push.sent).toEqual([
      {
        to: u.token,
        body: 'A friend joined PaisaRoll with your invite.',
        data: { url: 'paisaroll://invite', kind: 'N18', variant: 'v1' },
      },
    ]);
    expect(await rowById(row.id)).toMatchObject({ status: 'sent', sentAt: h.clock.now() });
    expect(await rowById(later.id)).toMatchObject({ status: 'scheduled', sentAt: null });
    expect(h.logs.lines.some((l) => l.includes('"code":"notification_sent"'))).toBe(true);
  });

  it('rotates copy variants, never the same one twice in a row (G6)', async () => {
    const u = await reachable();
    await plan(u, 'N18');
    await plan(u, 'N18');
    await run();
    at('2026-12-07', '10:00');
    await plan(u, 'N18');
    await run();
    expect(push.sent.map((m) => m.data.variant)).toEqual(['v1', 'v2', 'v1']);
    expect(push.sent.map((m) => m.body)).toEqual([
      'A friend joined PaisaRoll with your invite.',
      'Your invite worked: a friend just joined.',
      'A friend joined PaisaRoll with your invite.',
    ]);
  });

  it('skips class N without the reminders consent, and switched-off kinds (G13, §1.3)', async () => {
    const noConsent = await reachable({ consent: false });
    const a = await plan(noConsent, 'N18');
    const switchedOff = await reachable();
    await switchedOff.as('PUT', '/notification-prefs', {
      daily: true,
      dailyTime: '21:00',
      bills: true,
      salaryDay: true,
      checkin: true,
      goalsLevels: true,
      coinsInvites: false,
    });
    const b = await plan(switchedOff, 'N19');

    expect(await run()).toMatchObject({ sent: 0, skipped: 2 });
    expect(push.sent).toEqual([]);
    expect(await rowById(a.id)).toMatchObject({ status: 'skipped', skipReason: 'no_consent' });
    expect(await rowById(b.id)).toMatchObject({ status: 'skipped', skipReason: 'switched_off' });
  });

  // Lane R batch 3: PRD §10.4 (the master switch is the reminders consent) and notifications.md
  // §1.1 / G13 (class T needs no consent and is never a preference).
  it('a withdrawn reminders consent stops class N; class T still goes out with every switch off', async () => {
    const u = await reachable();
    h.clock.advance(1_000);
    const off = await u.as('PUT', '/consents/reminders', {
      status: 'withdrawn',
      documentVersion: DOC_VERSION,
    });
    expect(off.status).toBe(200);
    await u.as('PUT', '/notification-prefs', {
      daily: false,
      dailyTime: '21:00',
      bills: false,
      salaryDay: false,
      checkin: false,
      goalsLevels: false,
      coinsInvites: false,
    });
    const nudge = await plan(u, 'N13');
    const day = 86_400_000;
    const [file] = await h.db
      .insert(schema.privacyRequests)
      .values({
        userId: u.id,
        kind: 'export',
        status: 'ready',
        dueAt: new Date(h.clock.now().getTime() + day),
        downloadExpiresAt: new Date(h.clock.now().getTime() + 7 * day),
      })
      .returning();
    const exportReady = await plan(u, 'N04', h.clock.now(), `N04:${file!.id}`);

    expect(await run()).toMatchObject({ sent: 1, skipped: 1 });
    expect(await rowById(nudge.id)).toMatchObject({ status: 'skipped' });
    expect(await rowById(exportReady.id)).toMatchObject({ status: 'sent' });
    expect(push.sent.map((m) => m.data?.kind)).toEqual(['N04']);
  });

  it('skips a push when the active device has no token (G10, §4.4)', async () => {
    const u = await newUser(h);
    await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
    const row = await plan(u, 'N18');
    await run();
    expect(await rowById(row.id)).toMatchObject({ status: 'skipped', skipReason: 'no_device' });
  });

  it('fails a kind it has no copy for, or does not know', async () => {
    withoutN15Copy();
    const u = await reachable();
    const noCopy = await plan(u, 'N15');
    const [unknown] = await h.db
      .insert(schema.notifications)
      .values({
        userId: u.id,
        kind: 'N99',
        channel: 'push',
        dedupeKey: 'N99:x',
        scheduledFor: h.clock.now(),
        createdAt: h.clock.now(),
      })
      .returning();
    expect(await run()).toMatchObject({ sent: 0, failed: 2 });
    expect(await rowById(noCopy.id)).toMatchObject({ status: 'failed', skipReason: 'no_copy' });
    expect(await rowById(unknown!.id)).toMatchObject({
      status: 'failed',
      skipReason: 'unknown_kind',
    });
  });
});

describe('notifications-dispatch: the daily cap and priority (G4, §1.2)', () => {
  it('drops or defers a third class-N push, and sends the deferred one the next day', async () => {
    const u = await reachable();
    await plan(u, 'N18');
    await plan(u, 'N18');
    await run();
    at('2026-12-06', '12:00');
    const friend = await plan(u, 'N18');
    const reward = await plan(u, 'N19', h.clock.now(), 'N19:ref-1');

    expect(await run()).toMatchObject({ sent: 0, skipped: 1, deferred: 1 });
    expect(await run()).toMatchObject({ sent: 0, skipped: 0, deferred: 0 });
    expect(await rowById(friend.id)).toMatchObject({ status: 'skipped', skipReason: 'daily_cap' });
    expect(await rowById(reward.id)).toMatchObject({ status: 'skipped', skipReason: 'deferred' });
    const copy = (await rowsOf(u)).find((r) => r.dedupeKey === 'N19:ref-1#d1');
    expect(copy).toMatchObject({
      status: 'scheduled',
      scheduledFor: new Date(ist('2026-12-07', '08:00')),
    });

    // A producer retrying the original key plans nothing new.
    expect(
      await scheduleNotification(h.db, {
        userId: u.id,
        kind: 'N19',
        dedupeKey: 'N19:ref-1',
        scheduledFor: h.clock.now(),
        at: h.clock.now(),
      }),
    ).toBeNull();

    at('2026-12-07', '08:00');
    expect(await run()).toMatchObject({ sent: 1 });
    expect(push.sent.map((m) => m.data.kind)).toEqual(['N18', 'N18', 'N19']);
    expect(await rowById(copy!.id)).toMatchObject({ status: 'sent' });
  });

  it('gives the last free slot to the higher rank; a kind with no copy takes none', async () => {
    withoutN15Copy();
    const u = await reachable();
    await plan(u, 'N18');
    await run();
    at('2026-12-06', '12:00');
    const noCopy = await plan(u, 'N15'); // rank 9, nothing to send yet
    const friend = await plan(u, 'N18'); // rank 7
    await plan(u, 'N19'); // rank 6
    await run();
    expect(await rowById(noCopy.id)).toMatchObject({ status: 'failed', skipReason: 'no_copy' });
    expect(await rowById(friend.id)).toMatchObject({ status: 'skipped', skipReason: 'daily_cap' });
    expect(push.sent.map((m) => m.data.kind)).toEqual(['N18', 'N19']);
  });
});

describe('notifications-dispatch: quiet hours and the IST day boundary (G3, G12)', () => {
  it('holds a push due at 23:59 through runs at 23:59 and 00:00, and sends it once at 8 am', async () => {
    const u = await reachable();
    at('2026-12-06', '23:59');
    const row = await plan(u, 'N18');

    expect(await run()).toMatchObject({ sent: 0, waiting: 1 });
    at('2026-12-07', '00:00');
    expect(await run()).toMatchObject({ sent: 0, waiting: 0 });
    expect(await rowById(row.id)).toMatchObject({
      status: 'scheduled',
      scheduledFor: new Date(ist('2026-12-07', '08:00')),
    });
    expect(push.sent).toEqual([]);

    at('2026-12-07', '08:00');
    expect(await run()).toMatchObject({ sent: 1 });
    expect(await run()).toMatchObject({ sent: 0 });
    expect(push.sent).toHaveLength(1);
  });

  it('counts the cap per IST day: two sent at 21:30 leave the morning free', async () => {
    const u = await reachable();
    at('2026-12-06', '21:30');
    await plan(u, 'N18');
    await plan(u, 'N18');
    await run();
    at('2026-12-07', '08:00');
    await plan(u, 'N19');
    await plan(u, 'N18');
    expect(await run()).toMatchObject({ sent: 2 });
    expect(push.sent).toHaveLength(4);
  });
});

describe('notifications-dispatch: N05 and the deletion wait (retention §7.2)', () => {
  it('sends a held N05 at 8 am once, with the erasure date, after runs at 23:59 and 00:00', async () => {
    const u = await reachable();
    at('2026-12-06', '23:00');
    await requestDeletion(h.deps, u.id, 'under_18');
    expect(sms.sent).toEqual([]);

    at('2026-12-06', '23:59');
    await run();
    at('2026-12-07', '00:00');
    await run();
    expect(sms.sent).toEqual([]);

    at('2026-12-07', '08:00');
    expect(await run()).toMatchObject({ sent: 1 });
    await run();
    expect(sms.sent).toEqual([
      { phone: u.phone, template: 'deletion_notice', vars: { date: '5 Jan 2027' } },
    ]);
  });

  it('skips a held N05 whose deletion was cancelled overnight', async () => {
    const u = await reachable();
    at('2026-12-06', '23:00');
    await requestDeletion(h.deps, u.id, 'under_18');
    await cancelDeletion(h.deps, u.id, null);
    at('2026-12-07', '08:00');
    expect(await run()).toMatchObject({ sent: 0, skipped: 1 });
    expect(sms.sent).toEqual([]);
    expect((await rowsOf(u))[0]).toMatchObject({ kind: 'N05', skipReason: 'not_relevant' });
  });

  it('skips everything but N05 while the deletion waits', async () => {
    const u = await reachable();
    at('2026-12-06', '23:00');
    const friend = await plan(u, 'N18');
    await requestDeletion(h.deps, u.id, 'under_18');
    at('2026-12-07', '08:00');
    await run();
    expect(await rowById(friend.id)).toMatchObject({
      status: 'skipped',
      skipReason: 'deletion_scheduled',
    });
    expect(sms.sent).toHaveLength(1);
    expect(push.sent).toEqual([]);
  });
});

describe('dead push tokens (§4.3)', () => {
  it("clears the device's token when Expo's ticket says DeviceNotRegistered", async () => {
    const u = await reachable();
    push.deadTokens.add(u.token);
    const row = await plan(u, 'N18');
    expect(await run()).toMatchObject({ sent: 0, failed: 1, providerErrors: 0 });
    expect(await rowById(row.id)).toMatchObject({
      status: 'failed',
      skipReason: 'device_not_registered',
    });
    expect((await tokenOf(u)).token).toBeNull();
  });

  it('marks the messages failed when Expo cannot be reached, and counts it', async () => {
    const u = await reachable();
    const row = await plan(u, 'N18');
    const down: PushSender = {
      send: async () => {
        throw new Error('expo: status 503');
      },
      receipts: async () => new Map(),
    };
    expect(await run(down)).toMatchObject({ sent: 0, failed: 1, providerErrors: 1 });
    expect(await rowById(row.id)).toMatchObject({ status: 'failed', skipReason: 'provider_error' });
    expect((await tokenOf(u)).token).toBe(u.token);
  });

  it('clears a token whose receipt says DeviceNotRegistered, unless it has changed since', async () => {
    const a = await reachable();
    const b = await reachable();
    const da = await tokenOf(a);
    const db = await tokenOf(b);
    push.receiptErrors.set('t-a', 'DeviceNotRegistered');
    push.receiptErrors.set('t-b', 'DeviceNotRegistered');
    await b.as('PUT', '/devices/push-token', { expoPushToken: 'ExponentPushToken[new]' });

    const result = await checkReceipts(deps(), [
      { ticketId: 't-a', deviceRowId: da.id, token: a.token },
      { ticketId: 't-b', deviceRowId: db.id, token: b.token },
      { ticketId: 't-ok', deviceRowId: da.id, token: a.token },
    ]);
    expect(result).toEqual({ checked: 3, removed: 1 });
    expect((await tokenOf(a)).token).toBeNull();
    expect((await tokenOf(b)).token).toBe('ExponentPushToken[new]');
  });
});
