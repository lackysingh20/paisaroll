import { listBills, markBillPaid, skipBill } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { newUser, rs, setUpTracker, takeQuiz, type Member, type User } from './helpers';

/**
 * Bill dates around midnight IST (18:30 UTC). The salary day is the 1st, so the last night of a
 * month is also the last night of the cycle.
 */
const h = useHarness();

async function at(iso: string, u?: Member) {
  h.clock.set(new Date(iso).toISOString());
  await u?.refresh(); // not a new sign-in: these steps are too close for the code limits
}

async function member(iso: string) {
  await at(iso);
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

async function newBill(u: User, dueDay: number) {
  const res = await u.as('POST', '/bills', {
    name: 'Bike EMI',
    amountPaise: rs(3_000),
    dueDay,
    category: 'emis',
  });
  expect(res.status).toBe(201);
  return res.body as { id: string; current: unknown; nextDueDate: string };
}
const pay = (u: User, id: string, body: Record<string, unknown> = {}) =>
  u.as('POST', `/bills/${id}/paid`, body, { 'idempotency-key': randomUUID() });
const shown = async (u: User) => {
  const res = await u.as('GET', '/bills');
  expectContract(res, listBills, 200);
  return res.body.bills[0];
};

describe('a bill on the 31st, marked paid around midnight IST', () => {
  it('in the last second of 28 February: paid on the 28th, inside February', async () => {
    const u = await member('2027-02-10T10:00+05:30');
    const emi = await newBill(u, 31);
    expect(emi.nextDueDate).toBe('2027-02-28');
    await at('2027-02-28T23:59:59.999+05:30', u);
    const res = await pay(u, emi.id);
    expectContract(res, markBillPaid, 200);
    expect(res.body.entry).toMatchObject({ entryDate: '2027-02-28', amountPaise: rs(3_000) });
    expect(res.body.bill.current).toEqual({
      dueDate: '2027-02-28',
      status: 'paid',
      settledOn: '2027-02-28',
    });
    // One millisecond later it is March, and March's date shows.
    await at('2027-03-01T00:00+05:30', u);
    expect(await shown(u)).toMatchObject({
      nextDueDate: '2027-03-31',
      current: { dueDate: '2027-03-31', status: 'unpaid', settledOn: null },
    });
  });

  it('at 00:00 on 1 March: February’s is settled, with a spend dated 1 March', async () => {
    const u = await member('2027-02-10T10:00+05:30');
    const emi = await newBill(u, 31);
    await at('2027-03-01T00:00+05:30', u);
    expect(await shown(u)).toMatchObject({
      nextDueDate: '2027-03-31',
      current: { dueDate: '2027-02-28', status: 'unpaid' },
    });
    // "Tomorrow" in IST is refused even though it is still 28 February in UTC.
    expect((await pay(u, emi.id, { paidOn: '2027-03-02' })).status).toBe(400);
    const res = await pay(u, emi.id);
    expectContract(res, markBillPaid, 200);
    expect(res.body.entry.entryDate).toBe('2027-03-01');
    expect(res.body.bill.current).toEqual({
      dueDate: '2027-03-31',
      status: 'unpaid',
      settledOn: null,
    });
    const rows = await h.db
      .select()
      .from(schema.billOccurrences)
      .where(eq(schema.billOccurrences.billId, emi.id));
    expect(rows).toMatchObject([{ dueDate: '2027-02-28', status: 'paid' }]);
  });

  it('skipped just after midnight, the skip is dated the new IST day', async () => {
    const u = await member('2027-02-10T10:00+05:30');
    const emi = await newBill(u, 31);
    await at('2027-02-28T00:00+05:30', u); // still 27 February in UTC
    const res = await u.as('POST', `/bills/${emi.id}/skip`);
    expectContract(res, skipBill, 200);
    expect(res.body.current).toEqual({
      dueDate: '2027-02-28',
      status: 'skipped',
      settledOn: '2027-02-28',
    });
    expect((await shown(u)).current).toEqual(res.body.current); // and read back from the database
  });
});

describe('a bill added around midnight IST', () => {
  it.each([
    ['2027-01-31T23:59:59.999+05:30', '2027-01-31'],
    ['2027-02-01T00:00+05:30', '2027-02-28'], // still 31 January in UTC
  ])('added at %s, due day 31 is first due on %s', async (iso, due) => {
    const u = await member('2027-01-20T10:00+05:30');
    await at(iso, u);
    expect(await newBill(u, 31)).toMatchObject({
      nextDueDate: due,
      current: { dueDate: due, status: 'unpaid' },
    });
  });
});
