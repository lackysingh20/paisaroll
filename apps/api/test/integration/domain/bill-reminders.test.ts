import { randomUUID } from 'node:crypto';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { dispatchDue, scheduleBillReminders } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser, rs, setUpTracker, takeQuiz, type User } from './helpers';

const h = useHarness();
let push: TestPushSender;
beforeEach(() => {
  push = new TestPushSender('test');
});

const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();
async function at(date: string, time: string, ...us: User[]) {
  h.clock.set(ist(date, time));
  for (const u of us) await u.renew();
}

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

/** A tracker user with reminders on and a push token, set up on 5 January 2027. */
async function userWithBill(bill: Record<string, unknown> = {}) {
  await at('2027-01-05', '10:00');
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u, { salaryDay: 1 });
  const consent = await u.as('PUT', '/consents/reminders', {
    status: 'granted',
    documentVersion: DOC_VERSION,
  });
  expect(consent.status).toBe(200);
  const token = `ExponentPushToken[${randomUUID()}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  const res = await u.as('POST', '/bills', {
    name: 'Rent',
    amountPaise: rs(15_000),
    dueDay: 12,
    category: 'rent',
    ...bill,
  });
  expect(res.status).toBe(201);
  return { u, billId: res.body.id as string };
}

const rowsOf = (u: User) =>
  h.db.select().from(schema.notifications).where(eq(schema.notifications.userId, u.id));

describe('job bill-reminders (notifications §2.2)', () => {
  it('N07 two days before: planned once, sent with the bill name, date and link', async () => {
    const { u, billId } = await userWithBill();
    await at('2027-01-09', '10:00');
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 0 });
    await at('2027-01-10', '10:00');
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 1 });
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 0 });
    expect((await rowsOf(u)).map((r) => r.dedupeKey)).toEqual([`N07:${billId}:2027-01-12`]);

    await dispatch();
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      body: "Rent is due on 12 Jan. Mark it paid once it's done.",
      data: { url: 'paisaroll://bills', kind: 'N07', variant: 'v1' },
    });
  });

  // Lane R batch 3: PRD §6.19 "Two bills same day: both listed; one push per bill".
  it('two bills due the same day: one N08 each, both sent (class T is outside the daily cap)', async () => {
    const { u } = await userWithBill();
    const wifi = await u.as('POST', '/bills', {
      name: 'Wifi',
      amountPaise: rs(800),
      dueDay: 12,
      category: 'bills',
    });
    expect(wifi.status).toBe(201);
    await at('2027-01-12', '10:00');
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 2 });
    await dispatch();
    // One push per bill; the second takes the next copy variant (G6).
    expect(push.sent).toHaveLength(2);
    expect(push.sent.filter((m) => m.body.includes('Rent'))).toHaveLength(1);
    expect(push.sent.filter((m) => m.body.includes('Wifi'))).toHaveLength(1);
  });

  it('N08 opens the bills list too, where Mark paid is (conflict-log 99)', async () => {
    await userWithBill();
    await at('2027-01-12', '10:00');
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 1 });
    await dispatch();
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      body: 'Rent is due today.',
      data: { url: 'paisaroll://bills', kind: 'N08', variant: 'v1' },
    });
  });

  it('N08 on the day; dropped when the bill is paid before it goes out (G5)', async () => {
    const { u, billId } = await userWithBill();
    await at('2027-01-12', '10:00', u);
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 1 });
    const paid = await u.as(
      'POST',
      `/bills/${billId}/paid`,
      {},
      { 'idempotency-key': randomUUID() },
    );
    expect(paid.status).toBe(200);
    await dispatch();
    expect(push.sent).toHaveLength(0);
    expect(await rowsOf(u)).toMatchObject([
      { kind: 'N08', status: 'skipped', skipReason: 'not_relevant' },
    ]);
  });

  it('none for a bill with reminders off, or for users waiting for deletion', async () => {
    const { u } = await userWithBill({ remind: false });
    const { u: leaving } = await userWithBill();
    await h.db
      .update(schema.users)
      .set({ status: 'deletion_scheduled' })
      .where(eq(schema.users.id, leaving.id));
    await at('2027-01-12', '10:00');
    expect(await scheduleBillReminders(h.deps)).toEqual({ scheduled: 0 });
    expect(await rowsOf(u)).toEqual([]);
  });

  it('refuses a push whose bill name carries a rupee amount (G2)', async () => {
    const { u } = await userWithBill({ name: 'Rent ₹15000' });
    await at('2027-01-12', '10:00');
    await scheduleBillReminders(h.deps);
    await dispatch();
    expect(push.sent).toHaveLength(0);
    expect(await rowsOf(u)).toMatchObject([{ status: 'failed', skipReason: 'amount_in_text' }]);
  });
});
