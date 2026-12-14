import {
  createBill,
  deleteBill,
  getTrackerSummary,
  listBills,
  markBillPaid,
  pullEntries,
  skipBill,
  updateBill,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { ev, istDay, newUser, push, rs, setUpTracker, takeQuiz, type User } from './helpers';

// The test clock starts on Sunday 6 Dec 2026, 10:00 IST. The tracker's salary day is the 1st, so the
// cycle is 1–31 Dec and the next salary day is 1 Jan.
const h = useHarness();
const DAY = 86_400_000;

async function trackedUser() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}

const bill = (extra: Record<string, unknown> = {}) => ({
  name: 'Rent',
  amountPaise: rs(15_000),
  dueDay: 10,
  category: 'rent',
  ...extra,
});

async function newBill(u: User, body: Record<string, unknown> = bill()) {
  const res = await u.as('POST', '/bills', body);
  expectContract(res, createBill, 201);
  return res.body;
}

const today = () => istDay(h.clock.now());

function pay(u: User, id: string, body: Record<string, unknown> = {}, key = randomUUID()) {
  return u.as('POST', `/bills/${id}/paid`, body, { 'idempotency-key': key });
}

async function summary(u: User) {
  const res = await u.as('GET', '/tracker/summary');
  expectContract(res, getTrackerSummary, 200);
  return res.body;
}

async function nextDay(u: User, days = 1) {
  h.clock.advance(days * DAY);
  await u.renew();
}

describe('bills (PRD §6.16–6.17)', () => {
  it('adds a bill with the defaults and lists unpaid first by due date', async () => {
    const u = await trackedUser();
    const rent = await newBill(u, { name: 'Rent', amountPaise: rs(15_000), dueDay: 10 });
    expect(rent).toMatchObject({
      name: 'Rent',
      repeatsMonthly: true,
      category: 'bills',
      remind: true,
      source: 'manual',
      nextDueDate: '2026-12-10',
      current: { dueDate: '2026-12-10', status: 'unpaid', settledOn: null },
    });
    await newBill(u, bill({ name: 'Bike EMI', dueDay: 7, category: 'emis' }));
    const phone = await newBill(u, bill({ name: 'Phone', amountPaise: rs(500), dueDay: 8 }));
    expect((await pay(u, phone.id)).status).toBe(200);

    const list = await u.as('GET', '/bills');
    expectContract(list, listBills, 200);
    expect(list.body.bills.map((b: { name: string }) => b.name)).toEqual([
      'Bike EMI',
      'Rent',
      'Phone',
    ]);

    for (const bad of [{ name: 'R' }, { amountPaise: 99 }, { dueDay: 32 }]) {
      expectContract(await u.as('POST', '/bills', bill(bad)), createBill, 400);
    }
  });

  it('marks paid as a spend in the bill’s category, once; the entry reaches the pull', async () => {
    const u = await trackedUser();
    const rent = await newBill(u);
    const res = await pay(u, rent.id);
    expectContract(res, markBillPaid, 200);
    expect(res.body.entry).toMatchObject({
      type: 'expense',
      source: 'bill',
      billId: rent.id,
      amountPaise: rs(15_000),
      category: 'rent',
      note: 'Rent',
      entryDate: today(),
    });
    expect(res.body.bill.current).toEqual({
      dueDate: '2026-12-10',
      status: 'paid',
      settledOn: today(),
    });
    const again = await pay(u, rent.id);
    expectContract(again, markBillPaid, 409);
    expect(again.body.error.code).toBe('bill_already_settled');

    const pulled = await u.as('GET', '/entries');
    expectContract(pulled, pullEntries, 200);
    expect(pulled.body.changes).toContainEqual(res.body.entry);
    expect(await summary(u)).toMatchObject({ spentPaise: rs(15_000), billsDuePaise: 0 });

    const gym = await newBill(u, bill({ name: 'Gym', amountPaise: rs(1_200), dueDay: 20 }));
    const edited = await pay(u, gym.id, {
      amountPaise: rs(1_000),
      category: 'health',
      paidOn: '2026-12-05',
    });
    expectContract(edited, markBillPaid, 200);
    expect(edited.body.entry).toMatchObject({
      amountPaise: rs(1_000),
      category: 'health',
      entryDate: '2026-12-05',
    });
  });

  it('a credit-card bill paid with "Yes, I added them" keeps the balance (AC 10)', async () => {
    const u = await trackedUser();
    const card = await newBill(u, bill({ name: 'Card bill', amountPaise: rs(8_000) }));
    const before = await summary(u);
    const res = await pay(u, card.id, { record: 'card_bill_payment' });
    expectContract(res, markBillPaid, 200);
    expect(res.body.entry).toMatchObject({
      type: 'card_bill_payment',
      source: 'bill',
      amountPaise: rs(8_000),
      category: null,
    });
    expect(await summary(u)).toMatchObject({
      balancePaise: before.balancePaise,
      spentPaise: 0,
      billsDuePaise: 0,
    });
  });

  it('takes unpaid bills due before the salary day out of left until salary (§6.18 rule 6)', async () => {
    const u = await trackedUser();
    await newBill(u); // 10 Dec, ₹15,000
    await newBill(u, bill({ name: 'Gym', amountPaise: rs(1_000), dueDay: 3 })); // first due 3 Jan
    const phone = await newBill(u, bill({ name: 'Phone', amountPaise: rs(500), dueDay: 31 }));
    const before = await summary(u);
    expect(before.billsDuePaise).toBe(rs(15_500));
    expect(before.leftUntilSalaryPaise).toBe(
      before.balancePaise - rs(15_500) - before.setAsidePaise,
    );

    // Paying a bill as a spend moves it from bills to spent: counted once, not twice. The balance
    // counts spends logged after it was set (engine-spec §11.3), so pay a minute later.
    h.clock.advance(60_000);
    await pay(u, phone.id);
    const after = await summary(u);
    expect(after.billsDuePaise).toBe(rs(15_000));
    expect(after.leftUntilSalaryPaise).toBe(before.leftUntilSalaryPaise);
  });

  it('skips this month; a missed due date stays until the next one (owner ruling 2026-12-11)', async () => {
    const u = await trackedUser();
    const rent = await newBill(u, bill({ dueDay: 8 }));
    await nextDay(u, 3); // 9 Dec
    const list = await u.as('GET', '/bills');
    expect(list.body.bills[0]).toMatchObject({
      nextDueDate: '2027-01-08',
      current: { dueDate: '2026-12-08', status: 'unpaid' },
    });

    const skipped = await u.as('POST', `/bills/${rent.id}/skip`);
    expectContract(skipped, skipBill, 200);
    expect(skipped.body.current).toEqual({
      dueDate: '2027-01-08',
      status: 'unpaid',
      settledOn: null,
    });
    const ahead = await u.as('POST', `/bills/${rent.id}/skip`);
    expect(ahead.body.current).toEqual({
      dueDate: '2027-01-08',
      status: 'skipped',
      settledOn: '2026-12-09',
    });
    const third = await u.as('POST', `/bills/${rent.id}/skip`);
    expectContract(third, skipBill, 409);
    expect(third.body.error.code).toBe('bill_already_settled');
  });

  it('answers a retry with the same key once; the key on another body is refused (api.md rule 8)', async () => {
    const u = await trackedUser();
    const rent = await newBill(u);
    const key = randomUUID();
    const first = await pay(u, rent.id, {}, key);
    expectContract(first, markBillPaid, 200);
    const retry = await pay(u, rent.id, {}, key);
    expectContract(retry, markBillPaid, 200);
    expect(retry.body).toEqual(first.body);
    const other = await pay(u, rent.id, { amountPaise: rs(1) }, key);
    expectContract(other, markBillPaid, 409);
    expect(other.body.error.code).toBe('idempotency_key_reused');
    const noKey = await u.as('POST', `/bills/${rent.id}/paid`, {});
    expectContract(noKey, markBillPaid, 400);

    const mine = await h.db
      .select()
      .from(schema.entries)
      .where(and(eq(schema.entries.userId, u.id), eq(schema.entries.billId, rent.id)));
    expect(mine).toHaveLength(1);
  });

  it('needs the tracker to mark paid; the date must be in this cycle or the late window', async () => {
    const u = await newUser(h);
    const rent = await newBill(u);
    const early = await pay(u, rent.id);
    expectContract(early, markBillPaid, 404);
    expect(early.body.error.code).toBe('tracker_not_set_up');

    await takeQuiz(u);
    await setUpTracker(u);
    expectContract(await pay(u, rent.id, { paidOn: '2026-12-07' }), markBillPaid, 400);
    const closed = await pay(u, rent.id, { paidOn: '2026-10-31' });
    expectContract(closed, markBillPaid, 409);
    expect(closed.body.error.code).toBe('cycle_closed');
    // 20 Nov is in the cycle that closed on 30 Nov, still inside the late-entry window (CL 63).
    expectContract(await pay(u, rent.id, { paidOn: '2026-11-20' }), markBillPaid, 200);
  });

  it('a bill spend on a "No spend today" day clears the mark; a card payment does not (CL 70)', async () => {
    const u = await trackedUser();
    expect((await push(h, u, [ev.noSpend(h)])).status).toBe(200);
    const marks = () =>
      h.db.select().from(schema.noSpendDays).where(eq(schema.noSpendDays.userId, u.id));

    const card = await newBill(u, bill({ name: 'Card bill' }));
    await pay(u, card.id, { record: 'card_bill_payment' });
    expect((await marks())[0]!.cancelledAt).toBeNull();

    const rent = await newBill(u);
    await pay(u, rent.id);
    expect((await marks())[0]!.cancelledAt).not.toBeNull();
    const ledger = await h.db
      .select()
      .from(schema.coinLedger)
      .where(eq(schema.coinLedger.userId, u.id));
    expect(ledger.filter((r) => r.type === 'reverse')).toHaveLength(1);
  });

  it('edits only the fields sent; deleting hides the bill', async () => {
    const u = await trackedUser();
    const emi = await newBill(
      u,
      bill({ name: 'Bike EMI', category: 'emis', repeatsMonthly: false, remind: false }),
    );
    const edited = await u.as('PATCH', `/bills/${emi.id}`, { amountPaise: rs(16_000), dueDay: 12 });
    expectContract(edited, updateBill, 200);
    expect(edited.body).toMatchObject({
      amountPaise: rs(16_000),
      dueDay: 12,
      category: 'emis',
      repeatsMonthly: false,
      remind: false,
      nextDueDate: '2026-12-12',
    });

    expectContract(await u.as('DELETE', `/bills/${emi.id}`), deleteBill, 204);
    expect((await u.as('GET', '/bills')).body.bills).toEqual([]);
    expectContract(await u.as('PATCH', `/bills/${emi.id}`, { dueDay: 3 }), updateBill, 404);
  });

  it("never shows or changes another user's bill", async () => {
    const a = await trackedUser();
    const b = await trackedUser();
    const rent = await newBill(a);
    expect((await b.as('GET', '/bills')).body.bills).toEqual([]);
    expectContract(await b.as('PATCH', `/bills/${rent.id}`, { dueDay: 3 }), updateBill, 404);
    expectContract(await pay(b, rent.id), markBillPaid, 404);
    expectContract(await b.as('POST', `/bills/${rent.id}/skip`), skipBill, 404);
    expectContract(await b.as('DELETE', `/bills/${rent.id}`), deleteBill, 404);
    expect((await a.as('GET', '/bills')).body.bills[0].current.status).toBe('unpaid');
  });
});
