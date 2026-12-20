import { randomUUID } from 'node:crypto';
import { pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildJobDeps } from '../../../src/core/deps';
import type { TestSmsSender } from '../../../src/core/sms';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { dispatchDue, scheduleSalaryDayPushes } from '../../../src/modules/notifications';
import { TestPushSender } from '../../../src/modules/notifications/push';
import { testJobsConfig } from '../../support/config';
import { DOC_VERSION, expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push as pushEvents, rs, setUpTracker, takeQuiz } from './helpers';

// Item 3 of lane ws6/notifications-complete: N09 or N10 is chosen when the 9 am push is sent, not
// when it is planned at 00:10, so a balance put right before 9 am gets the right copy.
const h = useHarness();
const { notifications } = schema;
type User = Awaited<ReturnType<typeof newUser>>;
let push: TestPushSender;
beforeEach(() => {
  push = new TestPushSender('test');
});

const ist = (date: string, time: string) => new Date(`${date}T${time}:00.000+05:30`);

async function at(date: string, time: string, u: User) {
  h.clock.set(ist(date, time).toISOString());
  await u.renew();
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

const rowsOf = (u: User) => h.db.select().from(notifications).where(eq(notifications.userId, u.id));

/**
 * Salary day 1, balance set on 10 Jan, nothing logged before 1 Feb: the salary credit is skipped
 * at 00:05, so N10 is planned at 00:10.
 */
async function outdatedOnFeb1() {
  h.clock.set(ist('2027-01-10', '10:00').toISOString());
  const u = await newUser(h);
  await takeQuiz(u);
  expect((await setUpTracker(u, { salaryDay: 1, balancePaise: rs(40_000) })).status).toBe(200);
  expect(
    (
      await u.as('PUT', '/consents/reminders', {
        status: 'granted',
        documentVersion: DOC_VERSION,
      })
    ).status,
  ).toBe(200);
  const token = `ExponentPushToken[${randomUUID()}]`;
  expect((await u.as('PUT', '/devices/push-token', { expoPushToken: token })).status).toBe(204);

  await at('2027-02-01', '00:05', u);
  expect(await creditSalaries(h.deps)).toMatchObject({ skipped: 1 });
  await at('2027-02-01', '00:10', u);
  await closeCycles(h.deps);
  expect(await scheduleSalaryDayPushes(h.deps)).toEqual({ scheduled: 1 });
  expect(await rowsOf(u)).toMatchObject([{ kind: 'N10' }]);
  return u;
}

const N09_READ = [
  'Salary aayi! Your January read is ready and your new month is set up.',
  'Salary day, and good news about your money level. Your January read is ready.',
];

describe('salary-day push: N09 or N10 decided at send time (notifications §2.3, §3)', () => {
  it('a late expense re-credits the salary before 9 am: N09, not N10', async () => {
    const u = await outdatedOnFeb1();
    await at('2027-02-01', '08:30', u);
    // Saved offline on 30 Jan, synced now: the skipped credit is re-checked (§11.7 rule 5).
    const res = await pushEvents(h, u, [
      ev.create(
        h,
        expense(h, rs(300), { entryDate: '2027-01-30' }),
        undefined,
        ist('2027-01-30', '20:00'),
      ),
    ]);
    expectContract(res, pushEntries, 200);

    await at('2027-02-01', '09:00', u);
    await dispatch();
    expect(push.sent).toHaveLength(1);
    expect(N09_READ).toContain(push.sent[0]!.body);
    expect(push.sent[0]).toMatchObject({
      data: { url: 'paisaroll://monthly-read/2027-01-01', kind: 'N09' },
    });
    expect(await rowsOf(u)).toMatchObject([{ kind: 'N09', status: 'sent' }]);
  });

  it('the balance updated before 9 am: N09', async () => {
    const u = await outdatedOnFeb1();
    await at('2027-02-01', '08:45', u);
    expect((await u.as('PUT', '/tracker/balance', { amountPaise: rs(80_000) })).status).toBe(200);
    await at('2027-02-01', '09:00', u);
    await dispatch();
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]!.data).toMatchObject({ kind: 'N09' });
    expect(N09_READ).toContain(push.sent[0]!.body);
  });

  it('still outdated at 9 am: N10 as planned', async () => {
    const u = await outdatedOnFeb1();
    await at('2027-02-01', '09:00', u);
    await dispatch();
    expect(push.sent).toMatchObject([
      {
        body: 'Salary day! Update your balance, then read how January went.',
        data: { kind: 'N10', variant: 'read_v1' },
      },
    ]);
    expect(await rowsOf(u)).toMatchObject([{ kind: 'N10', status: 'sent' }]);
  });
});
