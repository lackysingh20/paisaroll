/**
 * The app killed while it syncs or saves (offline-sync.md §11, §13, §16 scenario 2 and "app killed
 * between any two steps"): after a relaunch every change is on the server once, and none is lost.
 */
import { asc } from 'drizzle-orm';

import { entries } from '@/core/db';

import {
  DAY,
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const START = Date.parse('2026-12-05T08:00:00.000Z');
const GOAL = '0193a1b2-0000-7000-8000-000000000001';
const KEY = '0193a1b2-0000-4000-8000-000000000001';

let clock: number;
let server: FakeServer;
let phone: Phone;

async function start() {
  await resetPhones();
  clock = START;
  server = fakeServer({ now: () => clock });
  phone = await startPhone({ server, now: () => clock, wait: (until) => (clock = until) });
}
beforeEach(start);
afterEach(() => phone.kill());

const phoneHolds = () =>
  phone.db
    .select()
    .from(entries)
    .orderBy(asc(entries.id))
    .all()
    .filter((e) => !e.deleted)
    .map((e) => ({ id: e.id, amountPaise: e.amountPaise, syncState: e.syncState }));
const serverHolds = () =>
  server
    .live()
    .map((e) => ({ id: e.id, amountPaise: e.fields.amountPaise, syncState: 'synced' }))
    .sort((a, b) => a.id.localeCompare(b.id));

/** The app is killed while a request hangs, then opened again. */
async function killWhileSending(fault: 'hang' | 'commit-then-hang') {
  const hung = server.hung();
  server.next(fault);
  void phone.engine.sync();
  await hung;
  phone.kill();
  await phone.relaunch();
}

describe('killed while an entry is being sent', () => {
  it.each([
    ['before it reached the server', 'hang'],
    ['after the server saved it, before the answer', 'commit-then-hang'],
  ] as const)('%s: one entry, sent again with the same id', async (_when, fault) => {
    const { id } = phone.store.createEntry(spend(24_000));
    await killWhileSending(fault);
    expect(phone.statuses()).toEqual(['queued']);
    expect(phone.store.getEntry(id)!.syncState).toBe('pending');

    expect(await phone.drain()).toEqual({ state: 'done' });
    const [first, second] = server.pushes().map((p) => p.events[0]!);
    expect(second!.eventId).toBe(first!.eventId);
    expect(serverHolds()).toEqual([{ id, amountPaise: 24_000, syncState: 'synced' }]);
    expect(server.entries.get(id)!.version).toBe(1);
    expect(phoneHolds()).toEqual(serverHolds());
  });

  it.each(['hang', 'commit-then-hang'] as const)(
    'a goal deposit (%s): the money is added once',
    async (fault) => {
      phone.store.queueDeposit({
        id: KEY,
        goalId: GOAL,
        amountPaise: 50_000,
        depositDate: '2026-12-05',
        recordedAt: clock,
      });
      await killWhileSending(fault);
      expect(await phone.drain()).toEqual({ state: 'done' });
      expect([...server.deposits]).toEqual([[KEY, { goalId: GOAL, amountPaise: 50_000 }]]);
      expect(phone.store.queuedDeposits()).toEqual([]);
    },
  );
});

/** One of everything the phone can queue. */
async function everyKindOfChange() {
  const edited = phone.store.createEntry(spend(1_000, '2026-12-04'));
  const deleted = phone.store.createEntry(spend(2_000, '2026-12-04'));
  await phone.drain();
  phone.store.updateEntry(edited.id, { amountPaise: 1_500 });
  phone.store.deleteEntry(deleted.id);
  phone.store.markNoSpend('2026-12-05');
  phone.store.createEntry({ ...spend(3_000, '2026-12-03'), note: 'chai' });
  phone.store.queueDeposit({
    id: KEY,
    goalId: GOAL,
    amountPaise: 50_000,
    depositDate: '2026-12-05',
    recordedAt: clock,
  });
}

describe('killed at any point', () => {
  it('of a sync: every change lands once, whatever statement was the last', async () => {
    await everyKindOfChange();
    const before = phone.statements();
    await phone.engine.sync();
    const steps = phone.statements() - before;
    expect(steps).toBeGreaterThan(20);

    for (let step = 1; step <= steps; step += 1) {
      phone.kill();
      await start();
      await everyKindOfChange();
      phone.dieAtStatement(step);
      await expect(phone.engine.sync()).rejects.toThrow();
      phone.kill();
      await phone.relaunch();

      expect(await phone.drain()).toEqual({ state: 'done' });
      expect(new Set(serverHolds().map((e) => e.amountPaise))).toEqual(new Set([1_500, 3_000]));
      expect(phoneHolds()).toEqual(serverHolds());
      // Each applied once: the edit and the delete are second versions, never thirds.
      expect([...server.entries.values()].map((e) => e.version).sort()).toEqual([1, 2, 2]);
      expect([...server.deposits.keys()]).toEqual([KEY]);
      expect(server.marks.size).toBe(1);
      expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
    }
  });

  it.each(['create', 'update', 'delete'] as const)(
    'of saving a change (%s): saved with its event, or not at all',
    async (kind) => {
      const act = (id: string) => {
        if (kind === 'create') phone.store.createEntry(spend(9_000));
        else if (kind === 'update') phone.store.updateEntry(id, { amountPaise: 9_000 });
        else phone.store.deleteEntry(id);
      };
      const setUp = async () => {
        const { id } = phone.store.createEntry(spend(1_000));
        await phone.drain();
        return id;
      };
      let id = await setUp();
      const before = phone.statements();
      act(id);
      const steps = phone.statements() - before;

      for (let step = 1; step <= steps; step += 1) {
        phone.kill();
        await start();
        id = await setUp();
        phone.dieAtStatement(step);
        expect(() => act(id)).toThrow();
        phone.kill();
        await phone.relaunch();
        expect(phone.store.status().pending).toBe(0);
        expect(await phone.drain()).toEqual({ state: 'done' });
        expect(phoneHolds()).toEqual([{ id, amountPaise: 1_000, syncState: 'synced' }]);
        expect(serverHolds()).toEqual(phoneHolds());
      }
    },
  );
});

describe('a full resync cut short (§13)', () => {
  /** Three synced entries, a restore that lost the oldest, and a pull that takes several pages. */
  async function restoreThatLostOne() {
    const made = [1_000, 2_000, 3_000].map((paise) => {
      clock += 1_000;
      return phone.store.createEntry(spend(paise));
    });
    await phone.drain();
    server.setPageSize(1);
    server.restore([made[0]!.id]);
    server.requests.splice(0);
    clock += DAY;
    return made.map((e) => e.id);
  }

  it.each([0, 1])(
    'the connection drops after %i pages: what the server lost still goes back to it',
    async (pages) => {
      const ids = await restoreThatLostOne();
      server.next(undefined); // the 410
      for (let i = 0; i < pages; i += 1) server.next(undefined);
      server.next('network');
      expect((await phone.engine.sync()).state).toBe('waiting');
      expect(await phone.drain()).toEqual({ state: 'done' });
      expect(serverHolds().map((e) => e.id)).toEqual(ids);
      expect(phoneHolds()).toEqual(serverHolds());
    },
  );

  it('the app is killed between pages: what the server lost still goes back to it', async () => {
    const ids = await restoreThatLostOne();
    server.next(undefined); // the 410
    server.next(undefined); // the first page
    await killWhileSending('hang');
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds().map((e) => e.id)).toEqual(ids);
    expect(phoneHolds()).toEqual(serverHolds());
  });
});
