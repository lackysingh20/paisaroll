import { schema } from '@paisaroll/db';
import { addDays, type LocalDate } from '@paisaroll/engine';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { dispatchDue, scheduleNotification } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser, type User } from './helpers';

/** Consent is read when a push goes out, not when it was planned (notifications G13; consents §7). */
const h = useHarness();
let push: TestPushSender;
beforeEach(() => {
  push = new TestPushSender('test');
});

const run = () =>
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

async function reminders(u: User, status: 'granted' | 'withdrawn') {
  h.clock.advance(1_000);
  const res = await u.as('PUT', '/consents/reminders', { status, documentVersion: DOC_VERSION });
  expect(res.status).toBe(200);
}

async function reachable() {
  const u = await newUser(h);
  await reminders(u, 'granted');
  const token = { expoPushToken: 'ExponentPushToken[me]' };
  expect((await u.as('PUT', '/devices/push-token', token)).status).toBe(204);
  return u;
}

const rowsOf = (u: User) =>
  h.db.select().from(schema.notifications).where(eq(schema.notifications.userId, u.id));

describe('stopping when consent is withdrawn', () => {
  it('a push planned before the withdrawal is not sent, and does not come back with a new yes', async () => {
    const u = await reachable();
    const inAnHour = new Date(h.clock.now().getTime() + 3_600_000);
    await scheduleNotification(h.db, {
      userId: u.id,
      kind: 'N18',
      dedupeKey: 'N18:friend',
      scheduledFor: inAnHour,
      at: h.clock.now(),
    });
    await reminders(u, 'withdrawn');
    h.clock.advance(3_600_000);
    expect(await run()).toMatchObject({ sent: 0, skipped: 1 });
    expect(await rowsOf(u)).toMatchObject([{ status: 'skipped', skipReason: 'no_consent' }]);

    await u.renew(); // an hour has passed: a fresh session
    await reminders(u, 'granted');
    expect(await run()).toMatchObject({ sent: 0 });
    expect(push.sent).toEqual([]);
  });
});

describe('N17 coins expiring (notifications §1.2 rank 8)', () => {
  it.each([
    { left: 25, sent: 1 },
    { left: 24, sent: 0 },
  ])('$left days before expiry: $sent sent', async ({ left, sent }) => {
    const u = await reachable();
    const today = '2026-12-06' as LocalDate; // the harness clock
    const on = addDays(today, left);
    await h.db.insert(schema.coinLedger).values({
      userId: u.id,
      type: 'earn',
      reason: 'tracker_setup',
      coins: 50,
      on: addDays(today, left - 365),
      expiresOn: on,
    });
    await scheduleNotification(h.db, {
      userId: u.id,
      kind: 'N17',
      dedupeKey: `N17:${on}`,
      scheduledFor: h.clock.now(),
      at: h.clock.now(),
    });
    expect(await run()).toMatchObject({ sent });
    expect(push.sent).toHaveLength(sent);
  });
});
