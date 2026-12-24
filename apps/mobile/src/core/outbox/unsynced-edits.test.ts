/**
 * Editing or deleting an entry that hasn't synced yet (offline-sync.md §8, §11): the server ends
 * with the one state the user left, whether or not an earlier try reached it.
 */
import { eq } from 'drizzle-orm';

import { entries, outbox } from '@/core/db';

import {
  answer,
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type Fault,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const START = Date.parse('2026-12-20T08:00:00.000Z');
/** Salary day is the 1st, so on 20 December October is closed for good (CL 63). */
const CLOSED = '2026-10-15';
const OPEN = '2026-12-20';

let clock: number;
let server: FakeServer;
let phone: Phone;

beforeEach(async () => {
  await resetPhones();
  clock = START;
  server = fakeServer({ now: () => clock });
  phone = await startPhone({ server, now: () => clock, wait: (until) => (clock = until) });
});
afterEach(() => phone.kill());

const serverHolds = () =>
  server.live().map((e) => ({
    id: e.id,
    amountPaise: e.fields.amountPaise,
    note: e.fields.note ?? null,
    entryDate: e.fields.entryDate,
  }));
const phoneHolds = () =>
  phone.db
    .select()
    .from(entries)
    .where(eq(entries.deleted, false))
    .all()
    .map(({ id, amountPaise, note, entryDate }) => ({ id, amountPaise, note, entryDate }));
const refusals = () =>
  phone.db.select().from(outbox).where(eq(outbox.status, 'rejected')).all().length;

/** Saves an entry, tries to send it, and loses the request (or only the answer). */
async function saveAndFail(fault: Fault, date = OPEN) {
  const { id } = phone.store.createEntry(spend(1_000, date));
  server.next(fault);
  expect((await phone.engine.sync()).state).toBe('waiting');
  expect(phone.store.getEntry(id)!.syncState).toBe('pending');
  return id;
}

describe('never sent: one event at most', () => {
  it('created, edited twice: one create with the last values', async () => {
    const { id } = phone.store.createEntry(spend(1_000, OPEN));
    phone.store.updateEntry(id, { amountPaise: 2_000, note: 'chai' });
    phone.store.updateEntry(id, { note: 'tea' });
    await phone.drain();
    expect(server.pushes().flatMap((p) => p.events)).toHaveLength(1);
    expect(serverHolds()).toEqual([{ id, amountPaise: 2_000, note: 'tea', entryDate: OPEN }]);
    expect(server.entries.get(id)!.version).toBe(1);
  });

  it('created, edited and deleted: the server hears nothing', async () => {
    const { id } = phone.store.createEntry(spend(1_000, OPEN));
    phone.store.updateEntry(id, { amountPaise: 2_000 });
    phone.store.deleteEntry(id);
    await phone.drain();
    expect(server.pushes()).toEqual([]);
    expect(phone.db.select().from(entries).all()).toEqual([]);
  });
});

describe('sent, with no answer: the server may or may not have it', () => {
  it.each(['network', 'commit-then-drop'] as const)('%s, then edited', async (fault) => {
    const id = await saveAndFail(fault);
    phone.store.updateEntry(id, { amountPaise: 2_000 });
    phone.store.updateEntry(id, { note: 'chai' });
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds()).toEqual([{ id, amountPaise: 2_000, note: 'chai', entryDate: OPEN }]);
    expect(phoneHolds()).toEqual(serverHolds());
    expect(refusals()).toBe(0);
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
  });

  it.each(['network', 'commit-then-drop'] as const)('%s, then deleted', async (fault) => {
    const id = await saveAndFail(fault);
    phone.store.updateEntry(id, { amountPaise: 2_000 });
    phone.store.deleteEntry(id);
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds()).toEqual([]);
    expect(phoneHolds()).toEqual([]);
    expect(refusals()).toBe(0);
    expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
  });
});

describe('the server refuses the create while a later change waits behind it', () => {
  it('the edit put it right: the entry goes as the user left it', async () => {
    const id = await saveAndFail('network', CLOSED);
    phone.store.updateEntry(id, { entryDate: OPEN });
    phone.store.updateEntry(id, { note: 'chai' });
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds()).toEqual([{ id, amountPaise: 1_000, note: 'chai', entryDate: OPEN }]);
    expect(phone.store.getEntry(id)).toMatchObject({ syncState: 'synced', rejectCode: null });
    expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
  });

  it('the same when the create and the edit go in separate batches', async () => {
    const id = await saveAndFail('network', CLOSED);
    phone.store.updateEntry(id, { entryDate: OPEN });
    server.next(answer(413)); // halves the batch: the create goes alone
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds()).toEqual([{ id, amountPaise: 1_000, note: null, entryDate: OPEN }]);
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
  });

  it('the edit didn’t: shown as refused, with the real reason, and tried once more only', async () => {
    const id = await saveAndFail('network', CLOSED);
    phone.store.updateEntry(id, { note: 'chai' });
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds()).toEqual([]);
    expect(phone.store.getEntry(id)).toMatchObject({
      note: 'chai',
      syncState: 'rejected',
      rejectCode: 'cycle_closed', // "That month is closed. Change the date or delete this entry."
    });
    expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 1, stuck: 0 });
    const sent = server.pushes().length;
    await phone.engine.sync();
    expect(server.pushes()).toHaveLength(sent);
  });

  it('it was deleted: gone from the phone, with nothing left over', async () => {
    const id = await saveAndFail('network', CLOSED);
    phone.store.deleteEntry(id);
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(serverHolds()).toEqual([]);
    expect(phone.store.getEntry(id)).toBeUndefined();
    expect(refusals()).toBe(0);
  });
});

describe('the server refuses an edit of an entry it has', () => {
  it('a later pull keeps the refused edit on show (§6: never dropped silently)', async () => {
    const { id } = phone.store.createEntry(spend(1_000, OPEN));
    await phone.drain();
    phone.store.updateEntry(id, { entryDate: CLOSED });
    await phone.drain();
    expect(phone.store.getEntry(id)).toMatchObject({ syncState: 'rejected', entryDate: CLOSED });

    // The server's copy changes and comes down in the next pull.
    const row = server.entries.get(id)!;
    Object.assign(row, { version: 2, changeSeq: 99 });
    await phone.drain();
    expect(phone.store.getEntry(id)).toMatchObject({
      syncState: 'rejected',
      rejectCode: 'cycle_closed',
      entryDate: CLOSED,
    });

    // Fix sends the change against the server's copy, and both agree again.
    phone.store.updateEntry(id, { entryDate: OPEN, amountPaise: 3_000 });
    await phone.drain();
    expect(serverHolds()).toEqual([{ id, amountPaise: 3_000, note: null, entryDate: OPEN }]);
    expect(phoneHolds()).toEqual(serverHolds());
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
  });

  it('Delete on it removes the server’s copy too', async () => {
    const { id } = phone.store.createEntry(spend(1_000, OPEN));
    await phone.drain();
    phone.store.updateEntry(id, { entryDate: CLOSED });
    await phone.drain();
    phone.store.deleteEntry(id);
    await phone.drain();
    expect(serverHolds()).toEqual([]);
    expect(phoneHolds()).toEqual([]);
  });
});
