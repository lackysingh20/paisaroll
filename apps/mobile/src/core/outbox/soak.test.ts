/**
 * A long run of sync (offline-sync.md §16): changes made while requests fail, answers get lost and the
 * app is killed, all at random. At the end the server, the phone and a plain list of what the user did
 * must agree. The random numbers come from a seed, so a failure repeats.
 *
 * 1,000 changes with the other tests. The full soak:
 *   SOAK_CHANGES=10000 SOAK_SEED=1 npx jest src/core/outbox/soak.test.ts
 */
import { entries } from '@/core/db';

import {
  answer,
  fakeServer,
  istDay,
  resetPhones,
  startPhone,
  type Fault,
} from './testing/sync-harness';

declare const process: { env: Record<string, string | undefined> };
const SEED = Number(process.env.SOAK_SEED ?? 20261226);
const CHANGES = Number(process.env.SOAK_CHANGES ?? 1_000);
const START = Date.parse('2026-12-10T06:30:00.000Z');
const GOALS = [1, 2, 3].map((n) => `0193a1b2-0000-7000-8000-00000000000${n}`);
const CATEGORIES = ['food', 'travel', 'shopping'] as const;

/** mulberry32: small, and the same everywhere. */
function randomFrom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

it(`${CHANGES} changes with random disconnects all reach the server, once (seed ${SEED})`, async () => {
  const random = randomFrom(SEED);
  const chance = (p: number) => random() < p;
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)]!;
  const rupees = () => (1 + Math.floor(random() * 5_000)) * 100;

  await resetPhones();
  let clock = START;
  const server = fakeServer({ now: () => clock });
  const phone = await startPhone({
    server,
    now: () => clock,
    wait: (until) => (clock = Math.max(clock, until)),
    random,
  });

  const seen = { network: 0, lost: 0, refused: 0, killed: 0, during: 0 };
  let refusedInARow = 0;
  const trouble = (): Fault => {
    // Five 5xx in a row set a change aside for good (§11), which isn't a disconnect.
    if (refusedInARow < 2 && chance(0.05)) {
      refusedInARow++;
      seen.refused++;
      return pick([
        answer(500),
        answer(503, { 'Retry-After': '30' }),
        answer(429, { 'Retry-After': '5' }),
      ]);
    }
    refusedInARow = 0;
    if (chance(0.12)) return (seen.network++, 'network');
    if (chance(0.12)) return (seen.lost++, 'commit-then-drop');
    return undefined;
  };
  server.always(trouble);

  /** What the user did, kept the simplest way there is. */
  const wanted = new Map<string, { amountPaise: number; category: string; note: string | null }>();
  const ids: string[] = [];
  const created = new Set<string>();
  const deposits = new Map<string, number>();
  const made = { created: 0, updated: 0, deleted: 0, deposited: 0 };

  function change() {
    clock += Math.floor(random() * 5_000);
    const roll = random();
    const id = pick(ids.length ? ids : ['']);
    if (roll < 0.03) {
      const key = `0193a1b2-0000-4000-8000-${String(++made.deposited).padStart(12, '0')}`;
      const amountPaise = rupees();
      deposits.set(key, amountPaise);
      phone.store.queueDeposit({
        id: key,
        goalId: pick(GOALS),
        amountPaise,
        depositDate: istDay(clock),
        recordedAt: clock,
      });
    } else if (id && roll < 0.35) {
      const next = { amountPaise: rupees(), note: chance(0.5) ? `n${made.updated}` : null };
      phone.store.updateEntry(id, next);
      wanted.set(id, { ...wanted.get(id)!, ...next });
      made.updated++;
    } else if (id && roll < 0.5) {
      phone.store.deleteEntry(id);
      wanted.delete(id);
      ids[ids.indexOf(id)] = ids.at(-1)!;
      ids.pop();
      made.deleted++;
    } else {
      const fields = { amountPaise: rupees(), category: pick(CATEGORIES) };
      const entry = phone.store.createEntry({
        ...fields,
        type: 'expense',
        entryDate: istDay(clock),
        source: 'manual',
      });
      wanted.set(entry.id, { ...fields, note: null });
      ids.push(entry.id);
      created.add(entry.id);
      made.created++;
    }
  }

  for (let done = 0; done < CHANGES;) {
    const some = Math.min(CHANGES - done, 1 + Math.floor(random() * 20));
    for (let i = 0; i < some; i += 1) change();
    done += some;
    if (chance(0.05)) {
      const hung = server.hung();
      let armed = true;
      const hang = pick(['hang', 'commit-then-hang'] as const);
      server.next(() => (armed ? hang : undefined));
      // A back-off can be running: the request goes out only once it has passed.
      const syncing = phone.engine.sync({ retryNow: true });
      const outcome = await Promise.race([hung.then(() => 'hung' as const), syncing]);
      armed = false; // the sync may still be waiting out a back-off, and have sent nothing
      if (outcome === 'hung') {
        phone.kill();
        await phone.relaunch();
        seen.killed++;
      }
    } else if (chance(0.3) && done < CHANGES) {
      const syncing = phone.engine.sync();
      change(); // while the request is on its way
      done += 1;
      seen.during++;
      await syncing;
    } else await phone.engine.sync();
  }

  server.always();
  expect(await phone.drain()).toEqual({ state: 'done' });

  // It was a rough ride, or this proves little.
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(CHANGES / 500);
  expect(made.created + made.updated + made.deleted + made.deposited).toBe(CHANGES);

  const sorted = <T extends { id: string }>(rows: T[]) =>
    rows.sort((a, b) => (a.id < b.id ? -1 : 1));
  const user = sorted([...wanted].map(([id, fields]) => ({ id, ...fields })));
  const onServer = sorted(
    server.live().map(({ id, fields: f }) => ({
      id,
      amountPaise: f.amountPaise,
      category: f.category,
      note: f.note ?? null,
    })),
  );
  expect(onServer).toEqual(user);
  // One made and deleted before it was sent never gets there (§16 scenario 3).
  expect([...server.entries.keys()].filter((id) => !created.has(id))).toEqual([]);
  expect(new Map([...server.deposits].map(([key, d]) => [key, d.amountPaise]))).toEqual(deposits);

  const phoneHolds = () =>
    phone.db
      .select()
      .from(entries)
      .all()
      .filter((e) => !e.deleted);
  const versions = new Map(server.live().map((e) => [e.id, e.version]));
  for (const relaunched of [false, true]) {
    if (relaunched) {
      phone.kill();
      await phone.relaunch();
    }
    const rows = phoneHolds();
    expect(
      sorted(
        rows.map(({ id, amountPaise, category, note }) => ({ id, amountPaise, category, note })),
      ),
    ).toEqual(user);
    expect(rows.filter((e) => e.syncState !== 'synced')).toEqual([]);
    expect(rows.filter((e) => e.serverVersion !== versions.get(e.id))).toEqual([]);
    expect(phone.store.queuedDeposits()).toEqual([]);
    expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
  }
  phone.kill();
}, 600_000);
