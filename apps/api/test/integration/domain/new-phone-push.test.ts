import { randomUUID } from 'node:crypto';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { dispatchDue } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { useHarness, uuid } from '../../support/harness';
import { newUser } from './helpers';

// N03 (notifications §2.1; auth-sessions §5): a sign-in that revokes another device's session
// sends the security notice to that old device, once per revoked session. Class T: no switch, no
// `reminders` consent, not in the daily cap; quiet hours respected (the exemption is Proposed).
const h = useHarness();
const { notifications } = schema;
type User = Awaited<ReturnType<typeof newUser>>;
let push: TestPushSender;
beforeEach(() => {
  push = new TestPushSender('test');
});

const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

const dispatch = () =>
  dispatchDue({
    ...buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      smsSender: h.deps.smsSender as TestSmsSender,
    }),
    push,
  });

async function withToken(u: User) {
  const token = `ExponentPushToken[${randomUUID()}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  return token;
}

const n03Rows = (u: User) =>
  h.db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, u.id), eq(notifications.kind, 'N03')));

const sentN03 = () => push.sent.filter((m) => m.data.kind === 'N03');

describe('N03 new phone login', () => {
  it('goes to the old phone, not the new one, with §2.1 copy; never twice', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await newUser(h);
    const oldToken = await withToken(u);
    const fresh = await h.signIn(u.phone, { consents: [] });
    const newToken = `ExponentPushToken[${randomUUID()}]`;
    await h.call('PUT', '/devices/push-token', {
      token: fresh.tokens.accessToken,
      body: { expoPushToken: newToken },
    });

    await dispatch();
    expect(sentN03()).toEqual([
      expect.objectContaining({
        to: oldToken,
        title: 'Logged in on another phone',
        body: 'Your PaisaRoll account was just opened on a new phone. Not you? Contact support from the app.',
        data: expect.objectContaining({ url: 'paisaroll://you/help', kind: 'N03' }),
      }),
    ]);
    const [row] = await n03Rows(u);
    const [revoked] = await h.db
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.revokedReason, 'signed_in_elsewhere'));
    expect(row).toMatchObject({ status: 'sent', dedupeKey: `N03:${revoked!.id}` });

    await dispatch();
    expect(sentN03()).toHaveLength(1);
  });

  it('needs no reminders consent or switch, and does not use a daily-cap slot', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await newUser(h); // no reminders consent
    await withToken(u);
    await h.db.insert(schema.notificationPrefs).values({
      userId: u.id,
      bills: false,
      salaryDay: false,
      daily: false,
      checkin: false,
      goalsLevels: false,
      coinsInvites: false,
    });
    // The day's two class-N pushes are already sent (G4).
    const now = new Date(ist('2027-01-04', '10:00'));
    await h.db.insert(notifications).values(
      (['N12', 'N16'] as const).map((kind) => ({
        userId: u.id,
        kind,
        channel: 'push' as const,
        dedupeKey: `${kind}:test`,
        scheduledFor: now,
        createdAt: now,
        status: 'sent' as const,
        sentAt: now,
      })),
    );
    await h.signIn(u.phone, { consents: [] });
    await dispatch();
    expect(sentN03()).toHaveLength(1);
  });

  it('a sign-in at 11 pm is held to 8 am (quiet hours)', async () => {
    h.clock.set(ist('2027-01-04', '23:00'));
    const u = await newUser(h);
    await withToken(u);
    await h.signIn(u.phone, { consents: [] });
    await dispatch();
    expect(sentN03()).toEqual([]);
    h.clock.set(ist('2027-01-05', '08:05'));
    await dispatch();
    expect(sentN03()).toHaveLength(1);
  });

  it('nothing when the same phone signs in again, or the old phone had no live session', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await newUser(h);
    await withToken(u);
    const again = await h.signIn(u.phone, { deviceId: u.deviceId, consents: [] }); // same install
    expect(await n03Rows(u)).toEqual([]);

    const logout = await h.call('POST', '/auth/logout', { token: again.tokens.accessToken });
    expect(logout.status).toBe(204);
    await h.signIn(u.phone, { deviceId: uuid(), consents: [] }); // the old phone was signed out
    expect(await n03Rows(u)).toEqual([]);
  });

  it('skipped when the old phone never gave a push token', async () => {
    h.clock.set(ist('2027-01-04', '11:00'));
    const u = await newUser(h);
    const fresh = await h.signIn(u.phone, { consents: [] });
    await h.call('PUT', '/devices/push-token', {
      token: fresh.tokens.accessToken,
      body: { expoPushToken: `ExponentPushToken[${randomUUID()}]` },
    });
    await dispatch();
    expect(sentN03()).toEqual([]);
    expect(await n03Rows(u)).toMatchObject([{ status: 'skipped', skipReason: 'no_device' }]);
  });
});
