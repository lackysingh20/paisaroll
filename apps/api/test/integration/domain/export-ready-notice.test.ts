import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_MS } from '../../../src/core/clock';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { dispatchDue, sendExportReadyNotice } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { runExports } from '../../../src/modules/privacy/export-service';
import { testJobsConfig } from '../../support/config';
import { FakeExportStore } from '../../support/export-store';
import { useHarness } from '../../support/harness';
import { newUser, type User } from './helpers';

const store = new FakeExportStore();
const h = useHarness({ exportStore: store });
const sms = h.deps.smsSender as TestSmsSender;
let push: TestPushSender;
beforeEach(() => {
  store.objects.clear();
  push = new TestPushSender('test');
});

const ist = (date: string, time: string) => new Date(`${date}T${time}:00.000+05:30`);

/** The api's job deps as `buildJobDeps` makes them, with no N04 hook passed in. */
const jobDeps = () =>
  buildJobDeps({
    config: testJobsConfig(),
    db: h.db,
    logger: h.deps.logger,
    clock: h.clock,
    exportStore: store,
    smsSender: sms,
  });
const dispatch = () => dispatchDue({ ...jobDeps(), push });

let tokens = 0;
/** A user with a push token and no reminders consent: N04 is class T (§1.1, G13). */
async function withDevice() {
  const u = await newUser(h);
  tokens += 1;
  const token = `ExponentPushToken[n04-${tokens}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  return { ...u, token };
}

/** An export the job has finished: ready for 7 days. */
async function readyExport(u: Pick<User, 'id'>) {
  const now = h.clock.now();
  const [row] = await h.db
    .insert(schema.privacyRequests)
    .values({
      userId: u.id,
      kind: 'export',
      status: 'ready',
      requestedAt: now,
      dueAt: now,
      completedAt: now,
      downloadObject: `exports/${u.id}.json`,
      downloadExpiresAt: new Date(now.getTime() + 7 * DAY_MS),
    })
    .returning();
  return row!.id;
}

const rowsOf = (u: Pick<User, 'id'>) =>
  h.db.select().from(schema.notifications).where(eq(schema.notifications.userId, u.id));

const N04_MESSAGE = (token: string) => ({
  to: token,
  title: 'Your data is ready',
  body: 'Your PaisaRoll data export is ready to download for 7 days.',
  data: { url: 'paisaroll://you/privacy/export', kind: 'N04', variant: 'v1' },
});

describe('sendExportReadyNotice: N04 "Your data is ready" (notifications §2.1)', () => {
  it('plans one push per export, due now, however often it is called', async () => {
    const u = await withDevice();
    const exportId = await readyExport(u);
    await sendExportReadyNotice(h.deps, u.id, { exportId });
    await sendExportReadyNotice(h.deps, u.id, { exportId });

    expect(await rowsOf(u)).toEqual([
      expect.objectContaining({
        kind: 'N04',
        channel: 'push',
        dedupeKey: `N04:${exportId}`,
        status: 'scheduled',
        scheduledFor: h.clock.now(),
      }),
    ]);
  });

  it('is sent by the dispatcher with its copy, as class T: no reminders consent needed, switches ignored', async () => {
    const u = await withDevice();
    await u.as('PUT', '/notification-prefs', {
      daily: false,
      dailyTime: '21:00',
      bills: false,
      salaryDay: false,
      checkin: false,
      goalsLevels: false,
      coinsInvites: false,
    });
    await sendExportReadyNotice(h.deps, u.id, { exportId: await readyExport(u) });

    expect(await dispatch()).toMatchObject({ sent: 1, failed: 0, skipped: 0 });
    expect(push.sent).toEqual([N04_MESSAGE(u.token)]);
  });

  it('waits for 8 am when the export is ready in quiet hours (next allowed slot)', async () => {
    const u = await withDevice();
    h.clock.set(ist('2026-12-06', '23:30').toISOString());
    await sendExportReadyNotice(h.deps, u.id, { exportId: await readyExport(u) });

    expect(await dispatch()).toMatchObject({ sent: 0, waiting: 1 });
    expect(push.sent).toEqual([]);
    h.clock.set(ist('2026-12-07', '08:00').toISOString());
    expect(await dispatch()).toMatchObject({ sent: 1 });
    expect(push.sent).toEqual([N04_MESSAGE(u.token)]);
  });

  it('a second export gets its own push', async () => {
    const u = await withDevice();
    await sendExportReadyNotice(h.deps, u.id, { exportId: await readyExport(u) });
    await dispatch();
    h.clock.advance(10 * DAY_MS);
    await sendExportReadyNotice(h.deps, u.id, { exportId: await readyExport(u) });
    await dispatch();
    expect(push.sent).toHaveLength(2);
  });

  it('skips the push when the file is no longer there to download (G5)', async () => {
    const u = await withDevice();
    const exportId = await readyExport(u);
    await sendExportReadyNotice(h.deps, u.id, { exportId });
    await h.db
      .update(schema.privacyRequests)
      .set({ status: 'expired' })
      .where(eq(schema.privacyRequests.id, exportId));

    expect(await dispatch()).toMatchObject({ sent: 0, skipped: 1 });
    expect(push.sent).toEqual([]);
    expect(await rowsOf(u)).toEqual([
      expect.objectContaining({ status: 'skipped', skipReason: 'not_relevant' }),
    ]);
  });

  it("skips the push for another user's export id", async () => {
    const u = await withDevice();
    const other = await newUser(h);
    await sendExportReadyNotice(h.deps, u.id, { exportId: await readyExport(other) });
    expect(await dispatch()).toMatchObject({ sent: 0, skipped: 1 });
    expect(push.sent).toEqual([]);
  });
});

describe('buildJobDeps wires N04 as exportReadyNotice (WS-2 request)', () => {
  it('the export job plans N04 for each file it finishes', async () => {
    const u = await withDevice();
    const now = h.clock.now();
    const [queued] = await h.db
      .insert(schema.privacyRequests)
      .values({ userId: u.id, kind: 'export', status: 'queued', requestedAt: now, dueAt: now })
      .returning();

    expect(await runExports(jobDeps())).toMatchObject({ built: 1, failed: 0 });
    expect(await rowsOf(u)).toEqual([
      expect.objectContaining({ kind: 'N04', dedupeKey: `N04:${queued!.id}`, status: 'scheduled' }),
    ]);
    expect(await dispatch()).toMatchObject({ sent: 1 });
    expect(push.sent).toEqual([N04_MESSAGE(u.token)]);
  });
});
