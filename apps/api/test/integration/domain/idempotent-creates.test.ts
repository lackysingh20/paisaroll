import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { useHarness, uuid } from '../../support/harness';
import { newUser, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * api.md rule 8 on `POST /goals` and `POST /bills`: with an `Idempotency-Key`, a phone that never
 * heard the answer can send the same goal or bill again and still have one.
 */
const h = useHarness();
const TRIP = {
  kind: 'custom',
  tile: 'trip',
  name: 'Goa trip',
  targetPaise: rs(20_000),
  targetDate: '2027-06-30',
};
const RENT = { name: 'Rent', amountPaise: rs(12_000), dueDay: 5, category: 'bills' };

async function member() {
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  return u;
}
type Member = Awaited<ReturnType<typeof member>>;
const send = (u: Member, path: string, body: unknown, key?: string) =>
  u.as('POST', path, body, key ? { 'idempotency-key': key } : undefined);
const goalsOf = (u: Member) =>
  h.db.select().from(schema.goals).where(eq(schema.goals.userId, u.id));
const coinsOf = (u: Member) =>
  h.db.select().from(schema.coinLedger).where(eq(schema.coinLedger.userId, u.id));
const billsOf = (u: Member) =>
  h.db.select().from(schema.bills).where(eq(schema.bills.userId, u.id));

describe.each([
  { path: '/goals', body: TRIP, other: { ...TRIP, targetPaise: rs(30_000) }, rows: goalsOf },
  { path: '/bills', body: RENT, other: { ...RENT, amountPaise: rs(13_000) }, rows: billsOf },
])('POST $path with a key', ({ path, body, other, rows }) => {
  it('a repeat hears the first answer and adds nothing', async () => {
    const u = await member();
    const key = uuid();
    const first = await send(u, path, body, key);
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    const coins = await coinsOf(u);
    const again = await send(u, path, body, key);
    expect(again.status).toBe(201);
    expect(again.body).toEqual(first.body);
    expect(await rows(u)).toHaveLength(1);
    expect(await coinsOf(u)).toEqual(coins);
  });

  it('4 at the same moment make one', async () => {
    const u = await member();
    const key = uuid();
    const all = await Promise.all([1, 2, 3, 4].map(() => send(u, path, body, key)));
    expect(all.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(all.map((r) => r.body.id)).size).toBe(1);
    expect(await rows(u)).toHaveLength(1);
  });

  it('the key on something else is refused, and adds nothing', async () => {
    const u = await member();
    const key = uuid();
    await send(u, path, body, key);
    const res = await send(u, path, other, key);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('idempotency_key_reused');
    expect(await rows(u)).toHaveLength(1);
  });

  it('a repeat after an edit hears it as it is now, not a refusal', async () => {
    const u = await member();
    const key = uuid();
    const first = await send(u, path, body, key);
    h.clock.advance(60_000);
    const edit = await u.as('PATCH', `${path}/${first.body.id}`, { name: 'New name' });
    expect(edit.status).toBe(200);
    const again = await send(u, path, body, key);
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ id: first.body.id, name: 'New name' });
    expect(await rows(u)).toHaveLength(1);
  });

  it('two keys, or no key, make two', async () => {
    const u = await member();
    await send(u, path, body, uuid());
    await send(u, path, body, uuid());
    await send(u, path, body);
    await send(u, path, body);
    expect(await rows(u)).toHaveLength(4);
  });

  it("another member's use of the same key is their own", async () => {
    const [a, b] = [await member(), await member()];
    const key = uuid();
    const first = await send(a, path, body, key);
    const second = await send(b, path, body, key);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.id).not.toBe(first.body.id);
  });
});

it('the emergency fund too: a repeat is not told that one already exists', async () => {
  const u = await member();
  const key = uuid();
  const first = await send(u, '/goals', { kind: 'emergency' }, key);
  expect(first.status, JSON.stringify(first.body)).toBe(201);
  const again = await send(u, '/goals', { kind: 'emergency' }, key);
  expect(again.status).toBe(201);
  expect(again.body).toEqual(first.body);
  expect((await send(u, '/goals', TRIP, key)).status).toBe(409);
});

it('the last free place: a repeat of the fifth goal is not told there are too many', async () => {
  const u = await member();
  for (let i = 0; i < 4; i += 1) await send(u, '/goals', TRIP, uuid());
  const key = uuid();
  const fifth = await send(u, '/goals', TRIP, key);
  expect(fifth.status).toBe(201);
  const again = await send(u, '/goals', TRIP, key);
  expect(again.status).toBe(201);
  expect(again.body).toEqual(fifth.body);
});
