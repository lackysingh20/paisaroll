import { randomUUID } from 'node:crypto';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import { dispatchDue, scheduleNotification, type Kind } from '../../../src/modules/notifications';
import { TestPushSender, type PushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, useHarness } from '../../support/harness';
import { newUser, type User } from './helpers';

// The push service can't take a message back, so the attempt is saved before the send: whatever
// fails afterwards, the next run must not send it again.
const h = useHarness();
const { notifications } = schema;

const dispatch = (push: PushSender) =>
  dispatchDue({
    ...buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
      smsSender: h.deps.smsSender,
    }),
    push,
  });

/** A user with reminders on and a push token. */
async function reachable() {
  const u = await newUser(h);
  const consent = await u.as('PUT', '/consents/reminders', {
    status: 'granted',
    documentVersion: DOC_VERSION,
  });
  expect(consent.status).toBe(200);
  const token = `ExponentPushToken[${randomUUID()}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);
  return { ...u, token };
}

async function plan(u: Pick<User, 'id'>, kind: Kind, dedupeKey = `${kind}:once`) {
  const row = await scheduleNotification(h.db, {
    userId: u.id,
    kind,
    dedupeKey,
    scheduledFor: h.clock.now(),
    at: h.clock.now(),
  });
  return row!.id;
}

const rowById = async (id: string) =>
  (await h.db.select().from(notifications).where(eq(notifications.id, id)))[0]!;

/** Makes the database refuse every change to a notification, at once or only at commit. */
async function refuseSaves(when: 'at once' | 'at commit' = 'at once') {
  await h.pool.query(`
    create or replace function test_refuse() returns trigger language plpgsql as
      $$ begin raise exception 'refused'; end $$;
    ${
      when === 'at once'
        ? 'create trigger test_refuse before update on notifications'
        : `create constraint trigger test_refuse after update on notifications
             deferrable initially deferred`
    } for each row execute function test_refuse();`);
}
const allowSaves = () => h.pool.query('drop function if exists test_refuse cascade');
afterEach(allowSaves);

/** A push service that takes the messages, then `after` happens before its answer is saved. */
function pushThen(after: () => Promise<unknown>) {
  const push = new TestPushSender('test');
  const send = push.send.bind(push);
  push.send = async (messages) => {
    const tickets = await send(messages);
    await after();
    return tickets;
  };
  return push;
}

describe('a push goes out at most once', () => {
  it.each(['at once', 'at commit'] as const)(
    'when the save is refused %s: not sent until the attempt can be saved, then once',
    async (when) => {
      const id = await plan(await reachable(), 'N18');
      const push = new TestPushSender('test');
      await refuseSaves(when);
      expect(await dispatch(push)).toMatchObject({ sent: 0, usersFailed: 1 });
      expect(await dispatch(push)).toMatchObject({ sent: 0, usersFailed: 1 });
      expect(push.sent).toEqual([]);
      expect((await rowById(id)).status).toBe('scheduled');

      await allowSaves();
      expect(await dispatch(push)).toMatchObject({ sent: 1 });
      expect(push.sent).toHaveLength(1);
    },
  );

  it('when the database fails right after the send', async () => {
    const id = await plan(await reachable(), 'N18');
    const push = pushThen(refuseSaves);
    await dispatch(push);
    await allowSaves();
    await dispatch(push);
    expect(push.sent).toHaveLength(1);
    expect(await rowById(id)).toMatchObject({ status: 'sent', variant: 'v1' });
  });

  it('when the push service refuses it and that cannot be saved', async () => {
    const u = await reachable();
    await plan(u, 'N18');
    const push = pushThen(refuseSaves);
    push.deadTokens.add(u.token);
    expect(await dispatch(push)).toMatchObject({ sent: 0, usersFailed: 1 });
    await allowSaves();
    await dispatch(push);
    expect(push.sent).toHaveLength(1);
  });

  it('the attempt is saved, for other runs to see, before the push service is called', async () => {
    const id = await plan(await reachable(), 'N18');
    let during: string | undefined;
    const push = pushThen(async () => {
      during = (await rowById(id)).status;
    });
    expect(await dispatch(push)).toMatchObject({ sent: 1 });
    expect(during).not.toBe('scheduled');
  });
});

describe('a push that did not go', () => {
  it('is recorded as failed, with no send time, and leaves the day’s slots free', async () => {
    const u = await reachable();
    const ids = [await plan(u, 'N18', 'N18:a'), await plan(u, 'N19', 'N19:b')];
    const down: PushSender = {
      send: () => Promise.reject(new Error('down')),
      receipts: () => Promise.resolve(new Map()),
    };
    expect(await dispatch(down)).toMatchObject({ sent: 0, failed: 2, providerErrors: 1 });
    for (const id of ids) {
      expect(await rowById(id)).toMatchObject({
        status: 'failed',
        skipReason: 'provider_error',
        sentAt: null,
        variant: null,
      });
    }
    await plan(u, 'N18', 'N18:c');
    await plan(u, 'N19', 'N19:d');
    expect(await dispatch(new TestPushSender('test'))).toMatchObject({ sent: 2, deferred: 0 });
  });
});
