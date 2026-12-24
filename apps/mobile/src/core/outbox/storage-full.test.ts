/**
 * The phone's storage is full. SQLite's own error (`SQLITE_FULL`), from its own page limit: a write
 * fails as a whole, what was saved before stays, and everything goes on once there is room.
 */
import { entries, outbox, type LocalDb } from '@/core/db';

import {
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const START = Date.parse('2026-12-05T08:00:00.000Z');
let clock: number;
let server: FakeServer;
let phone: Phone;

const pages = (db: LocalDb) =>
  db.$client.getFirstSync<{ page_count: number }>('PRAGMA page_count')!.page_count;
/** No room for one more page. */
const fill = () => phone.db.$client.execSync(`PRAGMA max_page_count = ${pages(phone.db)}`);
const free = () => phone.db.$client.execSync('PRAGMA max_page_count = 1000000');
const rows = () => ({
  entries: phone.db.select().from(entries).all().length,
  events: phone.db.select().from(outbox).all().length,
});
const note = 'a note that takes up some room on a page';
const add = (amountPaise: number) => phone.store.createEntry({ ...spend(amountPaise), note });
/** Saves until the disk is full; the amounts that were saved. */
function addUntilFull(): number[] {
  const saved: number[] = [];
  for (let i = 1; i <= 1_000; i += 1) {
    try {
      add(i * 100);
      saved.push(i * 100);
    } catch (e) {
      expect(String((e as { cause?: unknown }).cause ?? e)).toMatch(/full|no transaction/);
      return saved;
    }
  }
  throw new Error('the disk never filled');
}

beforeEach(async () => {
  await resetPhones();
  clock = START;
  server = fakeServer({ now: () => clock });
  phone = await startPhone({ server, now: () => clock, wait: (until) => (clock = until) });
});
afterEach(() => phone.kill());

it('a save that doesn’t fit leaves nothing half done, and everything saved before stays', async () => {
  fill();
  const saved = addUntilFull();
  expect(rows()).toEqual({ entries: saved.length, events: saved.length });

  phone.kill();
  await phone.relaunch();
  expect(rows()).toEqual({ entries: saved.length, events: saved.length });
});

it('once there is room, saving and syncing go on', async () => {
  fill();
  const saved = addUntilFull();
  free();
  add(99_900);
  expect(await phone.drain()).toEqual({ state: 'done' });
  expect(server.live().map((e) => e.fields.amountPaise)).toEqual([...saved, 99_900]);
  expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
});

it('several at once: all or none, so trying again adds none twice', () => {
  fill();
  const saved = addUntilFull().length;
  const three = [1, 2, 3].map((n) => ({ ...spend(n * 10_000), note }));
  expect(() => phone.store.createEntries([...three, ...Array(200).fill(three[0])])).toThrow();
  expect(rows()).toEqual({ entries: saved, events: saved });
  free();
  expect(phone.store.createEntries(three)).toHaveLength(3);
  expect(rows()).toEqual({ entries: saved + 3, events: saved + 3 });
});

it.each<[string, (id: string) => void]>([
  ['an edit', (id) => void phone.store.updateEntry(id, { amountPaise: 77_700, note })],
  ['a delete', (id) => phone.store.deleteEntry(id)],
])('%s that doesn’t fit leaves the entry as it was', async (_, change) => {
  const ids = Array.from({ length: 400 }, () => phone.store.createEntry(spend(10_000)).id);
  await phone.drain();
  const events = rows().events;
  fill();
  let done = 0;
  expect(() => ids.forEach((id) => (change(id), (done += 1)))).toThrow();
  expect(rows().events).toBe(events + done);
  expect(phone.store.getEntry(ids[done]!)).toMatchObject({
    amountPaise: 10_000,
    syncState: 'synced',
  });
});

it('a copy of server data that doesn’t fit is skipped: the screen still gets its answer', () => {
  phone.store.saveSnapshot('goals', ['old']);
  fill();
  addUntilFull();
  expect(() => phone.store.saveSnapshot('goals', Array(5_000).fill('goal'))).not.toThrow();
  expect(phone.store.snapshot('goals')?.value).toEqual(['old']);
  free();
  phone.store.saveSnapshot('goals', ['new']);
  expect(phone.store.snapshot('goals')?.value).toEqual(['new']);
});

it('a sync the phone can’t save is asked for again, and counts once', async () => {
  const saved = Array.from({ length: 30 }, (_, i) => {
    add((i + 1) * 100);
    return (i + 1) * 100;
  });
  // Another phone's entries come down too, and don't fit.
  const other = await startPhone({
    server,
    now: () => clock,
    wait: (until) => (clock = until),
    file: '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8eaa',
  });
  for (let i = 0; i < 300; i += 1) other.store.createEntry({ ...spend(50_000 + i), note });
  await other.drain();
  fill();
  await expect(phone.engine.sync()).rejects.toThrow();
  free();
  expect(await phone.drain()).toEqual({ state: 'done' });
  expect(server.live()).toHaveLength(330);
  expect(phone.store.listEntries({ from: '2026-12-01', to: '2026-12-31' })).toHaveLength(330);
  expect(
    server
      .live()
      .slice(300)
      .map((e) => e.fields.amountPaise),
  ).toEqual(saved);
  other.kill();
});
