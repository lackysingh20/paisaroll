import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { notificationsDispatchJob } from '../../../src/jobs/notifications-dispatch';
import { jobs } from '../../../src/jobs/registry';
import { runJob } from '../../../src/jobs/run';
import { scheduleNotification } from '../../../src/modules/notifications';
import { TEST_ENV } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser } from './helpers';

const h = useHarness();

// The job reads its settings as Cloud Run gives them: the jobs env and the database's parts.
beforeEach(() => {
  const db = new URL(inject('databaseUrl'));
  const env: Record<string, string> = {
    ...TEST_ENV,
    DB_HOST: db.hostname,
    DB_PORT: db.port,
    DB_NAME: db.pathname.slice(1),
    DB_USER: decodeURIComponent(db.username),
    DB_PASSWORD: decodeURIComponent(db.password),
    DB_SSL: 'disable',
    LOG_LEVEL: 'fatal',
  };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.unstubAllEnvs();
  process.exitCode = undefined;
});

describe('the notifications-dispatch job', () => {
  it('is the registered handler', () => {
    expect(jobs['notifications-dispatch']).toBe(notificationsDispatchJob);
  });

  it('sends what is due and changes nothing when run again', async () => {
    const u = await newUser(h);
    await u.as('PUT', '/consents/reminders', { status: 'granted', documentVersion: DOC_VERSION });
    await u.as('PUT', '/devices/push-token', { expoPushToken: 'ExponentPushToken[job]' });
    // The job runs on the real clock: due an hour ago, so it is due now, outside quiet hours or not.
    const dueAt = new Date(Date.now() - 3_600_000);
    await scheduleNotification(h.db, {
      userId: u.id,
      kind: 'N18',
      dedupeKey: 'N18:job',
      scheduledFor: dueAt,
      at: dueAt,
    });

    expect(await runJob('notifications-dispatch')).toBe(0);
    const first = await h.db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, u.id));
    expect(first).toHaveLength(1);
    expect(first[0]!.status).not.toBe('failed');
    expect(first[0]!.status === 'sent' || first[0]!.scheduledFor > dueAt).toBe(true);

    expect(await runJob('notifications-dispatch')).toBe(0);
    const second = await h.db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, u.id));
    expect(second).toEqual(first);
    expect(process.exitCode ?? 0).toBe(0);
  });
});
