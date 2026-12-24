/**
 * A long time offline, then a reconnect (offline-sync.md §4, §6, §11): 500 changes of every kind
 * leave in the order they were made, and nothing lands twice on the server.
 */
import { entries } from '@/core/db';

import {
  fakeServer,
  HOUR,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const START = Date.parse('2026-12-05T08:00:00.000Z');
const QUEUED = 500;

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

/**
 * 300 entries already synced, then offline: 250 new ones, 150 edits and 100 deletes, taking turns.
 * Every one is an event of its own, because edits and deletes are of entries the server has.
 * Returns what the user should end up with.
 */
async function goOfflineAndMakeChanges() {
  const model = new Map<string, number>();
  const old = Array.from({ length: 300 }, (_, i) => {
    clock += 1000;
    const { id } = phone.store.createEntry(spend(1000 + i));
    model.set(id, 1000 + i);
    return id;
  });
  await phone.drain();
  expect(server.live()).toHaveLength(300);
  server.requests.splice(0);

  const made: { op: string; id: string }[] = [];
  for (let i = 0; i < QUEUED; i += 1) {
    clock += 1000;
    const turn = i % 10;
    if (turn < 5) {
      const { id } = phone.store.createEntry(spend(50_000 + i));
      model.set(id, 50_000 + i);
      made.push({ op: 'entry.create', id });
    } else {
      const id = old.shift()!;
      if (turn < 8) {
        phone.store.updateEntry(id, { amountPaise: 90_000 + i });
        model.set(id, 90_000 + i);
        made.push({ op: 'entry.update', id });
      } else {
        phone.store.deleteEntry(id);
        model.delete(id);
        made.push({ op: 'entry.delete', id });
      }
    }
  }
  expect(phone.store.status().pending).toBe(QUEUED);
  clock += HOUR;
  return { model, made };
}

function expectServerAndPhoneToHold(model: Map<string, number>) {
  const sorted = (rows: [string, number][]) => rows.sort(([a], [b]) => a.localeCompare(b));
  const wanted = sorted([...model]);
  expect(sorted(server.live().map((e) => [e.id, e.fields.amountPaise as number]))).toEqual(wanted);
  const onPhone = phone.db.select().from(entries).all();
  expect(sorted(onPhone.filter((e) => !e.deleted).map((e) => [e.id, e.amountPaise]))).toEqual(
    wanted,
  );
  expect(onPhone.every((e) => e.syncState === 'synced')).toBe(true);
  expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
}

it('500 mixed changes go in the order they were made, each once', async () => {
  const { model, made } = await goOfflineAndMakeChanges();
  expect(await phone.drain()).toEqual({ state: 'done' });

  const sent = server.pushes().flatMap((p) => p.events);
  expect(sent.map((e) => ({ op: e.op, id: e.entityId }))).toEqual(made);
  expect(new Set(sent.map((e) => e.eventId)).size).toBe(QUEUED);
  expect(server.pushes().map((p) => p.events.length)).toEqual([100, 100, 100, 100, 100]);
  expect(server.entries.size).toBe(300 + 250);
  expectServerAndPhoneToHold(model);
});

it('answers lost on the way: batches go again, still in order, and nothing lands twice', async () => {
  const { model, made } = await goOfflineAndMakeChanges();
  // Every other push is saved by the server and its answer lost, until each batch got through.
  let pushes = 0;
  server.always((r) => {
    if (r.method !== 'POST') return undefined;
    pushes += 1;
    return pushes % 2 === 1 ? 'commit-then-drop' : undefined;
  });
  expect(await phone.drain()).toEqual({ state: 'done' });

  const sent = server.pushes().map((p) => p.events.map((e) => e.eventId));
  expect(sent).toHaveLength(10);
  // Each batch went twice, unchanged, and the next one waited for its answer.
  for (let i = 0; i < 10; i += 2) expect(sent[i + 1]).toEqual(sent[i]);
  const firstTime = [...new Set(server.pushes().flatMap((p) => p.events))].filter(
    (e, i, all) => all.findIndex((other) => other.eventId === e.eventId) === i,
  );
  expect(firstTime.map((e) => ({ op: e.op, id: e.entityId }))).toEqual(made);
  expect(server.entries.size).toBe(300 + 250);
  // One edit or delete each: a second one applied would show as version 3.
  expect(Math.max(...[...server.entries.values()].map((e) => e.version))).toBe(2);
  expectServerAndPhoneToHold(model);
});
