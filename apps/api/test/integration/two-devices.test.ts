import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useHarness, uuid } from '../support/harness';
import { ev, expense, istDay, newUser, push, rs, setUpTracker, takeQuiz } from './domain/helpers';

/**
 * One member, two phones, the same entry, goal or bill within a second (offline-sync.md §8, §9).
 * Signing in on the second phone ends the first one's session, so two writes meet only when the
 * first phone's request was already past the sign-in check. `twoPhones` keeps both sessions open to
 * stand for that moment. Each case runs with A first, B first, and both at once.
 */
const h = useHarness();

type Phone = Awaited<ReturnType<typeof newUser>>;
async function twoPhones() {
  const a = await newUser(h);
  await takeQuiz(a);
  await setUpTracker(a);
  const s = await h.signIn(a.phone);
  const b: Phone = {
    ...a,
    deviceId: s.deviceId,
    as: (method, path, body, headers) =>
      h.call(method, path, {
        token: s.tokens.accessToken,
        ...(body === undefined ? {} : { body }),
        ...(headers ? { headers } : {}),
      }),
  };
  const refused = await push(h, a, [ev.create(h, expense(h, rs(10)))]);
  expect([refused.status, refused.body.error.reason]).toEqual([401, 'signed_in_elsewhere']);
  expect(await entriesOf(a.id)).toEqual([]);
  await h.db
    .update(schema.sessions)
    .set({ revokedAt: null, revokedReason: null })
    .where(eq(schema.sessions.userId, a.id));
  return { a, b };
}
const entriesOf = (userId: string) =>
  h.db.select().from(schema.entries).where(eq(schema.entries.userId, userId));
const ledger = (userId: string) =>
  h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, userId));
/** Coins the member holds for these reasons, taken-back ones subtracted. */
async function held(u: Phone) {
  const rows = await ledger(u.id);
  // Every award has its own key, so a second one for the same thing shows as a repeat.
  const keys = rows.map((r) => r.awardKey).filter((k) => k !== null);
  expect(new Set(keys).size, 'no award twice').toBe(keys.length);
  const balance = (await u.as('GET', '/coins')).body.balance as number;
  expect(balance).toBeGreaterThanOrEqual(0);
  return balance;
}

const ORDERS = ['A first', 'B first', 'both at once'] as const;
type Order = (typeof ORDERS)[number];
type Res = Awaited<ReturnType<Phone['as']>>;
async function run(
  order: Order,
  a: () => Promise<Res>,
  b: () => Promise<Res>,
): Promise<[Res, Res]> {
  if (order === 'both at once') return Promise.all([a(), b()]);
  if (order === 'A first') {
    const first = await a();
    h.clock.advance(400);
    return [first, await b()];
  }
  const first = await b();
  h.clock.advance(400);
  return [await a(), first];
}
const outcome = (res: Res) => {
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.results[0] as {
    status: string;
    code?: string;
    entity?: { version: number; changeSeq: number };
  };
};

describe.each(ORDERS)('entries, %s', (order) => {
  async function withEntry() {
    const phones = await twoPhones();
    const made = ev.create(h, expense(h, rs(240)));
    outcome(await push(h, phones.a, [made]));
    return { ...phones, id: made.entityId, coins: await held(phones.a) };
  }

  it('different fields: both changes are kept', async () => {
    const { a, b, id, coins } = await withEntry();
    const [ra, rb] = await run(
      order,
      () => push(h, a, [ev.update(h, id, 1, { amountPaise: rs(300) })]),
      () => push(h, b, [ev.update(h, id, 1, { category: 'eating_out' })]),
    );
    expect([outcome(ra).status, outcome(rb).status]).toEqual(['applied', 'applied']);
    expect(await entriesOf(a.id)).toMatchObject([
      { amountPaise: rs(300), category: 'eating_out', version: 3, deleted: false },
    ]);
    expect(await held(a)).toBe(coins);
  });

  it('the same field: the one that arrived last stays, and both phones can tell', async () => {
    const { a, b, id } = await withEntry();
    const [ra, rb] = await run(
      order,
      () => push(h, a, [ev.update(h, id, 1, { amountPaise: rs(300) })]),
      () => push(h, b, [ev.update(h, id, 1, { amountPaise: rs(500) })]),
    );
    const [va, vb] = [outcome(ra).entity!, outcome(rb).entity!];
    expect([va.version, vb.version].sort()).toEqual([2, 3]);
    expect(va.changeSeq > vb.changeSeq).toBe(va.version > vb.version);
    if (order === 'A first') expect(vb.version).toBe(3);
    if (order === 'B first') expect(va.version).toBe(3);
    const [row] = await entriesOf(a.id);
    expect(row).toMatchObject({ version: 3, amountPaise: va.version === 3 ? rs(300) : rs(500) });
  });

  it('deleted on one, edited on the other: the delete wins', async () => {
    const { a, b, id } = await withEntry();
    const [ra, rb] = await run(
      order,
      () => push(h, a, [ev.remove(h, id, 1)]),
      () => push(h, b, [ev.update(h, id, 1, { amountPaise: rs(500) })]),
    );
    expect(outcome(ra).status).toBe('applied');
    const edit = outcome(rb).status;
    if (order === 'A first') expect(edit).toBe('gone');
    if (order === 'B first') expect(edit).toBe('applied');
    expect(['applied', 'gone']).toContain(edit);
    expect(await entriesOf(a.id)).toMatchObject([{ deleted: true }]);
    // Both phones get the tombstone and nothing else.
    const pulled = (await b.as('GET', '/entries')).body.changes as Record<string, unknown>[];
    expect(pulled).toHaveLength(1);
    expect(Object.keys(pulled[0]!).sort()).toEqual(['changeSeq', 'deleted', 'id', 'version']);
    await held(a);
  });

  it('deleted on both: one tombstone', async () => {
    const { a, b, id } = await withEntry();
    const all = await run(
      order,
      () => push(h, a, [ev.remove(h, id, 1)]),
      () => push(h, b, [ev.remove(h, id, 1)]),
    );
    expect(all.map((r) => outcome(r).status).sort()).toEqual(['applied', 'gone']);
    expect(await entriesOf(a.id)).toMatchObject([{ deleted: true, version: 2 }]);
  });

  it('a first spend of the day on each: one streak day, and its coins once', async () => {
    const alone = await newUser(h);
    await takeQuiz(alone);
    await setUpTracker(alone);
    await push(h, alone, [ev.create(h, expense(h, rs(10)))]);
    const forOne = await held(alone);

    const { a, b } = await twoPhones();
    const all = await run(
      order,
      () => push(h, a, [ev.create(h, expense(h, rs(10)))]),
      () => push(h, b, [ev.create(h, expense(h, rs(20)))]),
    );
    expect(all.map((r) => outcome(r).status)).toEqual(['applied', 'applied']);
    expect(await entriesOf(a.id)).toHaveLength(2);
    expect((await a.as('GET', '/streak')).body.current).toBe(1);
    expect(await held(a)).toBe(forOne);
  });

  it('"No spend today" on both: one mark', async () => {
    const { a, b } = await twoPhones();
    const all = await run(
      order,
      () => push(h, a, [ev.noSpend(h)]),
      () => push(h, b, [ev.noSpend(h)]),
    );
    expect(
      all
        .map((r) => outcome(r))
        .map((o) => o.code ?? o.status)
        .sort(),
    ).toEqual(['already_marked', 'applied']);
    expect((await a.as('GET', '/streak')).body.current).toBe(1);
    await held(a);
  });

  it('"No spend today" on one, a spend on the other: the spend stands, with no no-spend coins', async () => {
    const { a, b } = await twoPhones();
    const [mark, spend] = await run(
      order,
      () => push(h, a, [ev.noSpend(h)]),
      () => push(h, b, [ev.create(h, expense(h, rs(90)))]),
    );
    expect(outcome(spend).status).toBe('applied');
    const m = outcome(mark);
    expect(['applied', 'day_has_entries']).toContain(m.code ?? m.status);
    expect((await a.as('GET', '/streak')).body.current).toBe(1);
    const rows = await ledger(a.id);
    const back = (id: string) => rows.some((r) => r.awardKey === `reversal:${id}`);
    const kept = rows.filter((r) => r.awardKey?.startsWith('no_spend_day:') && !back(r.id));
    expect(kept).toEqual([]);
    await held(a);
  });
});

describe.each(ORDERS)('goals, %s', (order) => {
  async function withGoal() {
    const phones = await twoPhones();
    const res = await phones.a.as('POST', '/goals', {
      kind: 'custom',
      tile: 'trip',
      name: 'Goa trip',
      targetPaise: rs(20_000),
      targetDate: '2027-06-06',
    });
    expect(res.status).toBe(201);
    return { ...phones, path: `/goals/${res.body.id}`, coins: await held(phones.a) };
  }
  const deposit = (u: Phone, path: string, rupees: number) =>
    u.as(
      'POST',
      `${path}/deposits`,
      { direction: 'deposit', amountPaise: rs(rupees), depositDate: istDay(h.clock.now()) },
      { 'idempotency-key': uuid() },
    );
  const goals = async (u: Phone) => (await u.as('GET', '/goals')).body.goals;

  it('a deposit on each that pass 25% together: both count, the milestone pays once', async () => {
    const { a, b, path, coins } = await withGoal();
    const all = await run(
      order,
      () => deposit(a, path, 3_000),
      () => deposit(b, path, 3_000),
    );
    expect(all.map((r) => r.status)).toEqual([201, 201]);
    expect(all.map((r) => r.body.milestonesCrossed).sort()).toEqual([[], [25]]);
    expect(await goals(a)).toMatchObject([{ savedPaise: rs(6_000), milestonesReached: [25] }]);
    const paid = all.reduce((n, r) => n + r.body.coinsAwarded, 0);
    expect(paid).toBeGreaterThan(0);
    expect(await held(a)).toBe(coins + paid);
  });

  it('name on one, target on the other: both changes are kept', async () => {
    const { a, b, path, coins } = await withGoal();
    const all = await run(
      order,
      () => a.as('PATCH', path, { name: 'Goa in May' }),
      () => b.as('PATCH', path, { targetPaise: rs(30_000) }),
    );
    expect(all.map((r) => r.status)).toEqual([200, 200]);
    expect(await goals(a)).toMatchObject([{ name: 'Goa in May', targetPaise: rs(30_000) }]);
    expect(await held(a)).toBe(coins);
  });

  it('deleted on one, a deposit on the other: the goal stays deleted and no reward is left', async () => {
    const { a, b, path, coins } = await withGoal();
    const [gone, added] = await run(
      order,
      () => a.as('DELETE', path),
      () => deposit(b, path, 6_000),
    );
    expect(gone.status).toBe(204);
    if (order === 'A first') expect(added.status).toBe(404);
    if (order === 'B first') expect(added.status).toBe(201);
    expect([201, 404]).toContain(added.status);
    expect(await goals(a)).toEqual([]);
    expect(await held(a)).toBe(coins);
  });

  it('deleted on one, edited on the other; and deleted on both: deleted once', async () => {
    const { a, b, path, coins } = await withGoal();
    const [gone, edit] = await run(
      order,
      () => a.as('DELETE', path),
      () => b.as('PATCH', path, { name: 'Goa in May' }),
    );
    expect(gone.status).toBe(204);
    expect([200, 404]).toContain(edit.status);
    expect(await goals(a)).toEqual([]);

    const second = await withGoal();
    const both = await run(
      order,
      () => second.a.as('DELETE', second.path),
      () => second.b.as('DELETE', second.path),
    );
    expect(both.map((r) => r.status).sort()).toEqual([204, 404]);
    expect([await held(a), await held(second.a)]).toEqual([coins, second.coins]);
  });
});

describe.each(ORDERS)('bills, %s', (order) => {
  async function withBill() {
    const phones = await twoPhones();
    const res = await phones.a.as('POST', '/bills', {
      name: 'Rent',
      amountPaise: rs(9_000),
      dueDay: 20,
    });
    expect(res.status).toBe(201);
    return { ...phones, path: `/bills/${res.body.id}` };
  }
  const pay = (u: Phone, path: string) =>
    u.as('POST', `${path}/paid`, {}, { 'idempotency-key': uuid() });
  const spends = async (u: Phone) => (await entriesOf(u.id)).map((e) => e.amountPaise);
  const bills = async (u: Phone) => (await u.as('GET', '/bills')).body.bills;

  it('marked paid on both: one payment', async () => {
    const { a, b, path } = await withBill();
    const all = await run(
      order,
      () => pay(a, path),
      () => pay(b, path),
    );
    expect(all.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await spends(a)).toEqual([rs(9_000)]);
  });

  it('paid on one, skipped on the other: the first stands', async () => {
    const { a, b, path } = await withBill();
    const [paid, skipped] = await run(
      order,
      () => pay(a, path),
      () => b.as('POST', `${path}/skip`),
    );
    expect([paid.status, skipped.status].sort()).toEqual([200, 409]);
    expect(await spends(a)).toEqual(paid.status === 200 ? [rs(9_000)] : []);
    expect((await bills(a))[0].current.status).toBe(paid.status === 200 ? 'paid' : 'skipped');
  });

  it('name on one, amount on the other: both changes are kept', async () => {
    const { a, b, path } = await withBill();
    const all = await run(
      order,
      () => a.as('PATCH', path, { name: 'House rent' }),
      () => b.as('PATCH', path, { amountPaise: rs(9_500) }),
    );
    expect(all.map((r) => r.status)).toEqual([200, 200]);
    expect(await bills(a)).toMatchObject([{ name: 'House rent', amountPaise: rs(9_500) }]);
  });

  it('deleted on one, paid on the other: the bill stays deleted, a payment made first stays', async () => {
    const { a, b, path } = await withBill();
    const [gone, paid] = await run(
      order,
      () => a.as('DELETE', path),
      () => pay(b, path),
    );
    expect(gone.status).toBe(204);
    if (order === 'A first') expect(paid.status).toBe(404);
    if (order === 'B first') expect(paid.status).toBe(200);
    expect([200, 404]).toContain(paid.status);
    expect(await bills(a)).toEqual([]);
    expect(await spends(a)).toEqual(paid.status === 200 ? [rs(9_000)] : []);
  });
});
