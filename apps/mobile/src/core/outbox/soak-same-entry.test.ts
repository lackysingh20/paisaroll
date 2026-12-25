/**
 * A long run of sync on the same few entries (offline-sync.md §16): edits and deletes pile up on an
 * entry whose create, edit or delete is still on its way, while answers get lost and the app is
 * killed. `soak.test.ts` spreads its changes over all entries; here most of them hit the newest five.
 *
 * 1,000 changes with the other tests. The full soak, with its time and memory:
 *   NODE_OPTIONS=--expose-gc SOAK_CHANGES=100000 SOAK_SEED=1 npx jest --runInBand soak-same-entry
 */
import { entries, outbox } from '@/core/db';

import {
  answer,
  fakeServer,
  istDay,
  resetPhones,
  startPhone,
  type Fault,
} from './testing/sync-harness';

declare const process: {
  env: Record<string, string | undefined>;
  memoryUsage(): { heapUsed: number; rss: number };
  stdout: { write(text: string): void };
};
declare const gc: (() => void) | undefined;
const SEED = Number(process.env.SOAK_SEED ?? 20261228);
const CHANGES = Number(process.env.SOAK_CHANGES ?? 1_000);
const START = Date.parse('2026-12-03T06:30:00.000Z');
const HOT = 5;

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

const heapMb = () => {
  if (typeof gc === 'function') gc();
  return Math.round(process.memoryUsage().heapUsed / 1e6);
};

it(`${CHANGES} edits and deletes of the same few entries (seed ${SEED})`, async () => {
  const random = randomFrom(SEED);
  const chance = (p: number) => random() < p;
  const began = Date.now();
  const heapBefore = heapMb();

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
  server.always((): Fault => {
    // Five 5xx in a row set a change aside for good (§11).
    if (refusedInARow < 2 && chance(0.05)) {
      refusedInARow++;
      seen.refused++;
      return answer(500);
    }
    refusedInARow = 0;
    if (chance(0.1)) return (seen.network++, 'network');
    if (chance(0.15)) return (seen.lost++, 'commit-then-drop');
    return undefined;
  });

  type Fields = { amountPaise: number; note: string | null };
  /** What the user did, kept the simplest way there is. */
  const wanted = new Map<string, Fields>();
  const live: string[] = [];
  const deleted = new Set<string>();
  const edits = new Map<string, number>();
  const made = { created: 0, updated: 0, deleted: 0 };

  function change() {
    clock += Math.floor(random() * 3_000);
    const roll = random();
    const from = chance(0.8) ? Math.max(0, live.length - HOT) : 0;
    const at = from + Math.floor(random() * (live.length - from));
    const id = live[at];
    if (id && roll < 0.6) {
      const next = {
        amountPaise: (1 + Math.floor(random() * 5_000)) * 100,
        note: chance(0.5) ? `n${made.updated}` : null,
      };
      phone.store.updateEntry(id, next);
      wanted.set(id, next);
      edits.set(id, (edits.get(id) ?? 0) + 1);
      made.updated++;
    } else if (id && roll < 0.75) {
      phone.store.deleteEntry(id);
      wanted.delete(id);
      live.splice(at, 1);
      deleted.add(id);
      made.deleted++;
    } else {
      const amountPaise = (1 + Math.floor(random() * 5_000)) * 100;
      const entry = phone.store.createEntry({
        amountPaise,
        type: 'expense',
        category: 'food',
        entryDate: istDay(clock),
        source: 'manual',
      });
      wanted.set(entry.id, { amountPaise, note: null });
      live.push(entry.id);
      made.created++;
    }
  }

  for (let done = 0; done < CHANGES;) {
    const some = Math.min(CHANGES - done, 1 + Math.floor(random() * 8));
    for (let i = 0; i < some; i += 1) change();
    done += some;
    if (chance(0.04)) {
      const hung = server.hung();
      let armed = true;
      const hang = chance(0.5) ? 'hang' : 'commit-then-hang';
      server.next(() => (armed ? hang : undefined));
      const syncing = phone.engine.sync({ retryNow: true });
      const outcome = await Promise.race([hung.then(() => 'hung' as const), syncing]);
      armed = false; // the sync may be waiting out a back-off, and have sent nothing
      if (outcome === 'hung') {
        phone.kill();
        await phone.relaunch();
        seen.killed++;
      }
    } else if (chance(0.5) && done < CHANGES) {
      const syncing = phone.engine.sync();
      change(); // the entry may be in the request that is on its way
      done += 1;
      seen.during++;
      await syncing;
    } else await phone.engine.sync();
  }

  server.always();
  expect(await phone.drain()).toEqual({ state: 'done' });

  // It was a rough ride, or this proves little.
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(CHANGES / 500);
  expect(made.created + made.updated + made.deleted).toBe(CHANGES);
  expect([...edits].filter(([id, n]) => n > 1 && deleted.has(id)).length).toBeGreaterThan(
    CHANGES / 100,
  );

  const byId = <T extends { id: string }>(rows: T[]) => rows.sort((a, b) => (a.id < b.id ? -1 : 1));
  const user = byId([...wanted].map(([id, f]) => ({ id, ...f })));
  expect(
    byId(
      server.live().map(({ id, fields: f }) => ({
        id,
        amountPaise: f.amountPaise,
        note: f.note ?? null,
      })),
    ),
  ).toEqual(user);
  const versions = new Map(server.live().map((e) => [e.id, e.version]));
  const rows = phone.db.select().from(entries).all();
  expect(
    byId(
      rows
        .filter((e) => !e.deleted)
        .map(({ id, amountPaise, note }) => ({ id, amountPaise, note })),
    ),
  ).toEqual(user);
  expect(rows.filter((e) => e.syncState !== 'synced')).toEqual([]);
  expect(rows.filter((e) => !e.deleted && e.serverVersion !== versions.get(e.id))).toEqual([]);
  expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });

  if (CHANGES > 1_000)
    process.stdout.write(
      `${JSON.stringify({
        ...{ seed: SEED, changes: CHANGES, ...made, ...seen },
        ...{ requests: server.requests.length, entryRows: rows.length },
        outboxRows: phone.db.select({ seq: outbox.seq }).from(outbox).all().length,
        ...{ seconds: Math.round((Date.now() - began) / 1000), heapBefore, heapAfter: heapMb() },
        rssMb: Math.round(process.memoryUsage().rss / 1e6),
      })}\n`,
    );
  phone.kill();
}, 7_200_000);
