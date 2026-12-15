import { schema } from '@paisaroll/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { SmsProviderError, TestSmsSender, type SmsSender } from '../../../src/core/sms';
import { sendDeletionNotice } from '../../../src/modules/notifications';
import { requestDeletion } from '../../../src/modules/privacy';
import { useHarness } from '../../support/harness';
import { newUser } from './helpers';

// WS2's deletion start calls its notice hook; here it does nothing, so each test sends N05 itself.
const h = useHarness({ deletionNotice: async () => {} });
const sms = h.deps.smsSender as TestSmsSender;
beforeEach(() => {
  sms.sent.length = 0;
});

// Asked at 10:00 IST on 6 Dec 2026: erased from 00:00 IST on 5 Jan 2027 (day 30).
const DAY_30 = '2027-01-04T18:30:00.000Z';

async function waitingUser() {
  const u = await newUser(h);
  const deletion = await requestDeletion(h.deps, u.id, 'under_18');
  expect(deletion.scheduledFor).toBe(DAY_30);
  return { ...u, scheduledFor: new Date(DAY_30) };
}

const rows = () => h.db.select().from(schema.notifications);

describe('sendDeletionNotice: N05 by SMS (notifications §2.1; WS-6 N05 row)', () => {
  it('sends at once outside quiet hours, with the erasure date, and logs it as sent', async () => {
    const u = await waitingUser();
    await sendDeletionNotice(h.deps, u.id, { scheduledFor: u.scheduledFor });

    expect(sms.sent).toEqual([
      { phone: u.phone, template: 'deletion_notice', vars: { date: '5 Jan 2027' } },
    ]);
    expect(await rows()).toEqual([
      expect.objectContaining({
        userId: u.id,
        kind: 'N05',
        channel: 'sms',
        dedupeKey: `N05:${DAY_30}`,
        status: 'sent',
        sentAt: h.clock.now(),
        scheduledFor: h.clock.now(),
      }),
    ]);
  });

  it('sends once for the same deletion, however often it is called', async () => {
    const u = await waitingUser();
    await sendDeletionNotice(h.deps, u.id, { scheduledFor: u.scheduledFor });
    await sendDeletionNotice(h.deps, u.id, { scheduledFor: u.scheduledFor });
    expect(sms.sent).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });

  it('waits for 8 am when asked in quiet hours, sending nothing now', async () => {
    const u = await waitingUser();
    h.clock.set('2026-12-06T17:30:00.000Z'); // 23:00 IST
    await sendDeletionNotice(h.deps, u.id, { scheduledFor: u.scheduledFor });
    expect(sms.sent).toEqual([]);
    expect(await rows()).toEqual([
      expect.objectContaining({
        kind: 'N05',
        status: 'scheduled',
        scheduledFor: new Date('2026-12-07T02:30:00.000Z'), // 08:00 IST
        sentAt: null,
      }),
    ]);
  });

  it('keeps a failed send as failed and throws, so the deletion start logs it', async () => {
    const u = await waitingUser();
    const failing: SmsSender = {
      send: async () => {
        throw new SmsProviderError('msg91: status 500');
      },
    };
    await expect(
      sendDeletionNotice({ ...h.deps, smsSender: failing }, u.id, { scheduledFor: u.scheduledFor }),
    ).rejects.toThrow('msg91: status 500');
    expect(await rows()).toEqual([
      expect.objectContaining({ status: 'failed', skipReason: 'provider_error', sentAt: null }),
    ]);
  });
});
