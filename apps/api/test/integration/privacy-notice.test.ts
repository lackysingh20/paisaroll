import { requestDeletion as requestDeletionRoute } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { DeletionNotice } from '../../src/core/deps';
import { sendSms, TestSmsSender } from '../../src/core/sms';
import { eraseDueAccounts, pendingDeletion, requestDeletion } from '../../src/modules/privacy';
import { buildJobDeps } from '../../src/core/deps';
import { testJobsConfig } from '../support/config';
import { expectContract, useHarness } from '../support/harness';

const PHONE = '+919876543210';
// The harness clock starts at 10:00 IST on 6 Dec 2026; day 30 starts 00:00 IST on 5 Jan 2027.
const DAY_30 = '2027-01-04T18:30:00.000Z';

const notices: { userId: string; scheduledFor: string }[] = [];
let failNotice = false;
const notice: DeletionNotice = async (_deps, userId, { scheduledFor }) => {
  if (failNotice) throw new Error('simulated notice failure');
  notices.push({ userId, scheduledFor: scheduledFor.toISOString() });
};

const h = useHarness({ deletionNotice: notice });
beforeEach(() => {
  notices.length = 0;
  failNotice = false;
});

type Me = Awaited<ReturnType<typeof h.signIn>>;

async function deleteFromApp(me: Me) {
  h.clock.advance(31_000);
  const sent = await h.sendOtp(PHONE, me.deviceId, { purpose: 'delete' }, me.tokens.accessToken);
  return h.call('POST', '/privacy/delete', {
    token: me.tokens.accessToken,
    body: { otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(PHONE)! },
  });
}

async function deleteFromWeb() {
  h.clock.advance(31_000);
  const sent = await h.call('POST', '/web/privacy/delete/otp', { body: { phone: PHONE } });
  return h.call('POST', '/web/privacy/delete', {
    body: { phone: PHONE, otpRequestId: sent.body.otpRequestId, code: h.sender.lastCodeFor(PHONE) },
  });
}

describe('N05 deletion notice (WS2 Q3 ruling)', () => {
  it('goes once, after the app request, with the erasure date', async () => {
    const me = await h.signIn(PHONE);
    const res = await deleteFromApp(me);
    expectContract(res, requestDeletionRoute, 202);
    expect(notices).toEqual([{ userId: me.user.id, scheduledFor: DAY_30 }]);
  });

  it('goes for the web page and the under-18 rule, but not for a request already waiting', async () => {
    const me = await h.signIn(PHONE);
    expect((await deleteFromWeb()).status).toBe(202);
    expect((await deleteFromWeb()).status).toBe(202);
    expect(notices).toHaveLength(1);

    // Past the 3-sends-in-10-minutes limit on codes, then keep the account.
    h.clock.advance(10 * 60_000);
    await h.call('POST', '/privacy/delete/cancel', {
      token: (await h.signIn(PHONE, { deviceId: me.deviceId })).tokens.accessToken,
    });
    await requestDeletion(h.deps, me.user.id, 'under_18');
    expect(notices).toHaveLength(2);
  });

  it('never fails the request: a failed notice is logged', async () => {
    failNotice = true;
    const me = await h.signIn(PHONE);
    const res = await deleteFromApp(me);
    expect(res.status).toBe(202);
    const [user] = await h.db.select().from(schema.users);
    expect(user?.status).toBe('deletion_scheduled');
    expect(h.logs.lines.some((l) => l.includes('"code":"deletion_notice_failed"'))).toBe(true);
  });
});

describe('pendingDeletion (for WS6 request b)', () => {
  it('gives the erasure date while waiting, and null once cancelled or erased', async () => {
    const me = await h.signIn(PHONE);
    expect(await pendingDeletion(h.db, me.user.id)).toBeNull();
    await requestDeletion(h.deps, me.user.id, 'under_18');
    expect(await pendingDeletion(h.db, me.user.id)).toEqual({ scheduledFor: new Date(DAY_30) });

    h.clock.set('2027-01-04T19:00:00.000Z');
    const jobs = buildJobDeps({
      config: testJobsConfig(),
      db: h.db,
      logger: h.deps.logger,
      clock: h.clock,
    });
    await eraseDueAccounts(jobs);
    expect(await pendingDeletion(h.db, me.user.id)).toBeNull();
  });
});

describe('sendSms (for WS6, request a)', () => {
  it("sends to the user's own number, decrypted in core", async () => {
    const me = await h.signIn(PHONE);
    const smsSender = new TestSmsSender('test');
    await sendSms(
      { ...h.deps, smsSender },
      { userId: me.user.id, template: 'deletion_notice', vars: { date: '5 Jan 2027' } },
    );
    expect(smsSender.sent).toEqual([
      { phone: PHONE, template: 'deletion_notice', vars: { date: '5 Jan 2027' } },
    ]);
  });

  it('refuses an erased account, whose number is gone', async () => {
    const me = await h.signIn(PHONE);
    await h.db
      .update(schema.users)
      .set({ status: 'deleted' })
      .where(eq(schema.users.id, me.user.id));
    const smsSender = new TestSmsSender('test');
    await expect(
      sendSms(
        { ...h.deps, smsSender },
        { userId: me.user.id, template: 'deletion_notice', vars: {} },
      ),
    ).rejects.toThrow('sms: no number for user');
    expect(smsSender.sent).toEqual([]);
  });
});
