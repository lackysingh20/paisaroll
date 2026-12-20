import { schema } from '@paisaroll/db';
import { describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import { createMsg91SmsSender, SmsNotConfiguredError, type SmsSender } from '../../../src/core/sms';
import { dispatchDue, sendDeletionNotice } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { requestDeletion } from '../../../src/modules/privacy';
import { testJobsConfig } from '../../support/config';
import { useHarness } from '../../support/harness';
import { newUser } from './helpers';

// N05 goes through WS2's SMS adapter (Q3 option a) and stays inert until the DLT template id is
// configured: no send, no failure, no provider error for the dispatcher job.
const h = useHarness({ deletionNotice: async () => {} });

/** A fake adapter that, like MSG91 without a template id, refuses before sending anything. */
function inertSms() {
  const attempts: unknown[] = [];
  const sender: SmsSender = {
    send: async (m) => {
      attempts.push(m);
      throw new SmsNotConfiguredError('msg91: not configured');
    },
  };
  return { sender, attempts };
}

async function waitingUser() {
  const u = await newUser(h);
  const deletion = await requestDeletion(h.deps, u.id, 'under_18');
  return { ...u, scheduledFor: new Date(deletion.scheduledFor) };
}

const rows = () => h.db.select().from(schema.notifications);
const ist = (date: string, time: string) =>
  new Date(Date.parse(`${date}T${time}:00.000+05:30`)).toISOString();

describe('N05 while the DLT template is not configured (inert)', () => {
  it('sendDeletionNotice: recorded as skipped, not thrown, logged once as inert', async () => {
    const u = await waitingUser();
    const sms = inertSms();
    await expect(
      sendDeletionNotice({ ...h.deps, smsSender: sms.sender }, u.id, {
        scheduledFor: u.scheduledFor,
      }),
    ).resolves.toBeUndefined();
    expect(sms.attempts).toHaveLength(1);
    expect(await rows()).toEqual([
      expect.objectContaining({
        kind: 'N05',
        status: 'skipped',
        skipReason: 'sms_not_configured',
        sentAt: null,
      }),
    ]);
    expect(h.logs.lines.filter((l) => l.includes('"code":"notification_sms_inert"'))).toHaveLength(
      1,
    );
  });

  it('a notice held over quiet hours: the 8 am dispatcher run skips it with no provider error', async () => {
    h.clock.set(ist('2026-12-06', '23:00'));
    const u = await waitingUser();
    const sms = inertSms();
    await sendDeletionNotice({ ...h.deps, smsSender: sms.sender }, u.id, {
      scheduledFor: u.scheduledFor,
    });
    expect(sms.attempts).toEqual([]);

    h.clock.set(ist('2026-12-07', '08:00'));
    const summary = await dispatchDue({
      ...buildJobDeps({
        config: testJobsConfig(),
        db: h.db,
        logger: h.deps.logger,
        clock: h.clock,
        smsSender: sms.sender,
      }),
      push: new TestPushSender('test'),
    });
    expect(summary).toMatchObject({ skipped: 1, failed: 0, providerErrors: 0, sent: 0 });
    expect(await rows()).toEqual([
      expect.objectContaining({ status: 'skipped', skipReason: 'sms_not_configured' }),
    ]);
  });

  it('the real MSG91 adapter with no template id: never calls MSG91', async () => {
    const u = await waitingUser();
    let calls = 0;
    const fetchFn = (async () => {
      calls += 1;
      return Response.json({ type: 'success' });
    }) as typeof fetch;
    const live = createMsg91SmsSender({ authKey: 'key', templates: {} }, fetchFn);
    await sendDeletionNotice({ ...h.deps, smsSender: live }, u.id, {
      scheduledFor: u.scheduledFor,
    });
    expect(calls).toBe(0);
    expect(await rows()).toEqual([
      expect.objectContaining({ status: 'skipped', skipReason: 'sms_not_configured' }),
    ]);
  });

  it('a real provider failure is still a failure', async () => {
    const u = await waitingUser();
    const failing: SmsSender = {
      send: async () => {
        throw new Error('msg91: status 500');
      },
    };
    await expect(
      sendDeletionNotice({ ...h.deps, smsSender: failing }, u.id, {
        scheduledFor: u.scheduledFor,
      }),
    ).rejects.toThrow('msg91: status 500');
  });
});
