/**
 * Two phones, one account (offline-sync §8, §12). One phone is active at a time: signing in on phone
 * B signs phone A out, and A keeps its changes until the same user signs in there again. So A's
 * changes always arrive after B's, and the rules in §8 decide what is kept.
 */
import {
  answer,
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const NOON = Date.parse('2026-12-10T06:30:00.000Z');
const TODAY = '2026-12-10';
const MONTH = { from: '2026-12-01', to: '2026-12-31' };

let clock: number;
let server: FakeServer;
let a: Phone;
let b: Phone;
let signedIn: 'a' | 'b';

/** One phone's connection: the server answers 401 to the phone that isn't signed in. */
const connection = (name: 'a' | 'b') => ({
  fetch: (request: Request) =>
    signedIn === name ? server.fetch(request) : Promise.resolve(answer(401, {}, 'session_revoked')),
});

const start = (name: 'a' | 'b') =>
  startPhone({
    server: connection(name),
    now: () => clock,
    wait: (until) => (clock = until),
    file: `phone-${name}`,
  });

/** Signs in on one phone and syncs it. */
async function syncOn(name: 'a' | 'b') {
  signedIn = name;
  expect(await (name === 'a' ? a : b).drain()).toEqual({ state: 'done' });
}

const later = () => (clock += 60_000);
const onServer = (id: string) => server.entries.get(id)!;

/** A lunch both phones have, synced. */
async function sharedLunch() {
  const { id } = a.store.createEntry({ ...spend(24_000, TODAY), note: 'Lunch' });
  await syncOn('a');
  await syncOn('b');
  expect(b.store.getEntry(id)).toMatchObject({ amountPaise: 24_000, note: 'Lunch' });
  later();
  return id;
}

beforeEach(async () => {
  await resetPhones();
  clock = NOON;
  server = fakeServer({ now: () => clock });
  signedIn = 'a';
  a = await start('a');
  b = await start('b');
});

afterEach(() => {
  a.kill();
  b.kill();
});

describe('the same entry changed on two phones while both are offline', () => {
  it('keeps both changes when they touch different fields', async () => {
    const id = await sharedLunch();
    a.store.updateEntry(id, { note: 'Team lunch' });
    later();
    b.store.updateEntry(id, { amountPaise: 30_000 });

    await syncOn('b');
    await syncOn('a');
    await syncOn('b');

    const both = { amountPaise: 30_000, note: 'Team lunch' };
    expect(onServer(id).fields).toMatchObject(both);
    expect(a.store.getEntry(id)).toMatchObject({ ...both, syncState: 'synced' });
    expect(b.store.getEntry(id)).toMatchObject({ ...both, syncState: 'synced' });
  });

  it('keeps the change that arrives last when they touch the same field', async () => {
    const id = await sharedLunch();
    a.store.updateEntry(id, { amountPaise: 25_000 });
    later();
    b.store.updateEntry(id, { amountPaise: 30_000 }); // made later, but arrives first

    await syncOn('b');
    await syncOn('a');
    await syncOn('b');

    expect(onServer(id).fields).toMatchObject({ amountPaise: 25_000 });
    expect(a.store.getEntry(id)).toMatchObject({ amountPaise: 25_000, syncState: 'synced' });
    expect(b.store.getEntry(id)).toMatchObject({ amountPaise: 25_000, syncState: 'synced' });
  });

  it.each([
    ['the delete arrives first', 'b'],
    ['the edit arrives first', 'a'],
  ] as const)('a delete wins when %s', async (_, deletedOn) => {
    const id = await sharedLunch();
    const [deleting, editing] = deletedOn === 'a' ? [a, b] : [b, a];
    deleting.store.deleteEntry(id);
    editing.store.updateEntry(id, { amountPaise: 30_000 });

    await syncOn('b');
    await syncOn('a');
    await syncOn('b');

    expect(server.live()).toEqual([]);
    for (const phone of [a, b]) {
      expect(phone.store.listEntries(MONTH)).toEqual([]);
      expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
    }
  });

  it('settles when both phones delete it', async () => {
    const id = await sharedLunch();
    a.store.deleteEntry(id);
    b.store.deleteEntry(id);

    await syncOn('b');
    await syncOn('a');

    expect(server.live()).toEqual([]);
    expect(a.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
  });
});

describe('the phone that was signed out', () => {
  it('keeps its changes, sends nothing, and carries on when the user signs in there again', async () => {
    a.store.createEntry(spend(10_000, TODAY));
    a.store.createEntry(spend(20_000, TODAY));
    signedIn = 'b';

    expect(await a.drain()).toEqual({ state: 'stopped', reason: 'unauthorized' });
    expect(a.statuses()).toEqual(['queued', 'queued']);
    expect(a.store.listEntries(MONTH)).toHaveLength(2);
    a.kill();
    await a.relaunch();
    expect(await a.drain()).toEqual({ state: 'stopped', reason: 'unauthorized' });
    expect(server.entries.size).toBe(0);

    await syncOn('a');

    expect(server.live()).toHaveLength(2);
    expect(a.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
  });

  it('ends with the same entries as the other phone', async () => {
    a.store.createEntry(spend(10_000, TODAY));
    b.store.createEntry(spend(20_000, TODAY));

    await syncOn('b');
    await syncOn('a');
    await syncOn('b');

    const amounts = (phone: Phone) =>
      phone.store
        .listEntries(MONTH)
        .map((e) => e.amountPaise)
        .sort();
    expect(amounts(a)).toEqual([10_000, 20_000]);
    expect(amounts(b)).toEqual([10_000, 20_000]);
  });
});

describe('goals on two phones', () => {
  it('counts the money added on each phone, once', async () => {
    const add = (phone: Phone, id: string, amountPaise: number) =>
      phone.store.queueDeposit({
        ...{ id, goalId: 'trip', amountPaise },
        ...{ depositDate: TODAY, recordedAt: clock },
      });
    add(a, 'deposit-a', 50_000);
    add(b, 'deposit-b', 70_000);

    await syncOn('b');
    await syncOn('a');
    await syncOn('a');

    expect([...server.deposits.values()]).toEqual([
      { goalId: 'trip', amountPaise: 70_000 },
      { goalId: 'trip', amountPaise: 50_000 },
    ]);
    expect(a.store.queuedDeposits()).toEqual([]);
    expect(b.store.queuedDeposits()).toEqual([]);
  });

  it('keeps a deposit as refused when its goal was deleted on the other phone', async () => {
    const deposit = { id: 'deposit-a', goalId: 'trip', amountPaise: 50_000 };
    a.store.queueDeposit({ ...deposit, depositDate: TODAY, recordedAt: clock });
    server.next(answer(404, {}, 'not_found')); // what the api answers for a deleted goal

    await syncOn('a');

    expect(server.deposits.size).toBe(0);
    expect(a.store.queuedDeposits()).toMatchObject([
      { ...deposit, syncState: 'rejected', rejectCode: 'not_found' },
    ]);
  });

  // §1: only deposits wait offline. Editing a goal needs internet, so two offline edits can't meet.
  it('has nothing that queues a goal edit', () => {
    const writes = Object.keys(a.store).filter((name) => /goal|deposit/i.test(name));
    expect(writes.sort()).toEqual(['queueDeposit', 'queuedDeposits', 'removeDeposit']);
  });
});

describe('"No spend today" on two phones', () => {
  it('marks the day once, and nothing is left waiting', async () => {
    a.store.markNoSpend(TODAY);
    b.store.markNoSpend(TODAY);

    await syncOn('b');
    await syncOn('a');

    expect([...server.marks.keys()]).toEqual([TODAY]);
    expect(b.store.noSpendSyncState(TODAY)).toBe('synced');
    // §5.1: the server refuses a second mark for the same day.
    expect(a.store.noSpendSyncState(TODAY)).toBe('rejected');
    expect(a.store.status()).toMatchObject({ pending: 0, stuck: 0 });
  });
});
