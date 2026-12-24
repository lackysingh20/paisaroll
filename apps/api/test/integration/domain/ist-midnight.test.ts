import { getStreak, getTrackerSummary, pushEntries } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { closeCycles, creditSalaries } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

/** The IST day turns at 18:30 UTC: 18:29 UTC is 23:59 IST, 18:31 UTC is 00:01 IST the next day. */
const h = useHarness();

async function at(iso: string, u?: User) {
  h.clock.set(iso);
  await u?.renew();
}
async function tracked(iso: string) {
  await at(iso);
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u); // salary day 1
  return u;
}
async function pushOk(u: User, event: unknown) {
  const res = await push(h, u, [event]);
  expectContract(res, pushEntries, 200);
  return res.body;
}
async function streak(u: User) {
  const res = await u.as('GET', '/streak');
  expectContract(res, getStreak, 200);
  return res.body;
}
async function summary(u: User) {
  const res = await u.as('GET', '/tracker/summary');
  expectContract(res, getTrackerSummary, 200);
  return res.body;
}

it('the streak day turns between 18:29 and 18:31 UTC', async () => {
  const u = await tracked('2026-12-06T04:30:00.000Z');

  await at('2026-12-06T18:29:00.000Z', u);
  await pushOk(u, ev.create(h, expense(h, rs(50), { entryDate: '2026-12-06' })));
  expect(await streak(u)).toMatchObject({
    current: 1,
    todayLogged: true,
    lastLoggedDay: '2026-12-06',
  });

  await at('2026-12-06T18:31:00.000Z', u);
  expect(await streak(u)).toMatchObject({ current: 1, todayLogged: false });
  await pushOk(u, ev.create(h, expense(h, rs(50), { entryDate: '2026-12-07' })));
  expect(await streak(u)).toMatchObject({
    current: 2,
    todayLogged: true,
    lastLoggedDay: '2026-12-07',
  });
});

it('tomorrow is a future date at 18:29 UTC and today at 18:31', async () => {
  const u = await tracked('2026-12-06T04:30:00.000Z');
  const dated7th = () => ev.create(h, expense(h, rs(50), { entryDate: '2026-12-07' }));

  await at('2026-12-06T18:29:00.000Z', u);
  expect((await pushOk(u, dated7th())).results[0]).toMatchObject({
    status: 'rejected',
    code: 'entry_date_in_future',
  });

  await at('2026-12-06T18:31:00.000Z', u);
  expect((await pushOk(u, dated7th())).results[0]).toMatchObject({ status: 'applied' });
});

it('the cycle turns between 18:29 and 18:31 UTC on the day before salary day', async () => {
  const u = await tracked('2026-12-06T04:30:00.000Z');

  await at('2026-12-31T18:29:00.000Z', u);
  await pushOk(u, ev.create(h, expense(h, rs(50), { entryDate: '2026-12-31' })));
  expect(await summary(u)).toMatchObject({
    cycle: { start: '2026-12-01', end: '2026-12-31' },
    daysToSalary: 1,
    spentPaise: rs(50),
  });
  expect(await creditSalaries(h.deps)).toMatchObject({ credited: 0 });
  expect(await closeCycles(h.deps)).toMatchObject({ closed: 0 });

  await at('2026-12-31T18:31:00.000Z', u);
  expect(await creditSalaries(h.deps)).toMatchObject({ credited: 1 });
  expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
  expect(await summary(u)).toMatchObject({
    cycle: { start: '2027-01-01', end: '2027-01-31' },
    daysToSalary: 31,
    spentPaise: 0,
  });
  const [closed] = await h.db
    .select()
    .from(schema.monthlySummaries)
    .where(eq(schema.monthlySummaries.userId, u.id));
  expect(closed).toMatchObject({
    cycleStart: '2026-12-01',
    cycleEnd: '2026-12-31',
    spentPaise: rs(50),
  });
});
