/**
 * The connection comes back after a long time offline (offline-sync.md §11): the signal alone sends
 * the 500 waiting entries, in order and once each, without waiting out the back-off.
 */
import { startScheduler, type Scheduler } from './scheduler';
import type { SyncOutcome } from './sync';
import {
  fakeServer,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const QUEUED = 500;

let clock: number;
let server: FakeServer;
let phone: Phone;
let scheduler: Scheduler;
let online: (reachable: boolean) => void;
let runs: Promise<SyncOutcome>[];

beforeEach(async () => {
  await resetPhones();
  clock = Date.parse('2026-12-05T08:00:00.000Z');
  runs = [];
  server = fakeServer({ now: () => clock });
  phone = await startPhone({ server, now: () => clock, wait: (until) => (clock = until) });
  scheduler = startScheduler({
    sync: (options) => {
      const run = phone.engine.sync(options);
      runs.push(run);
      return run;
    },
    now: () => clock,
    subscribeAppState: () => () => undefined,
    subscribeOnline: (callback) => {
      online = callback;
      return () => undefined;
    },
  });
  await runs[0];
});
afterEach(() => {
  scheduler.stop();
  phone.kill();
});

/** 500 entries saved with no connection, and one try to send them that got nowhere. */
async function saveOffline() {
  online(false);
  server.always(() => 'network');
  const saved = Array.from({ length: QUEUED }, (_, i) => {
    clock += 1000;
    return phone.store.createEntry(spend(1000 + i)).id;
  });
  expect(await scheduler.flush()).toMatchObject({ state: 'waiting' });
  expect(phone.store.status().pending).toBe(QUEUED);
  server.requests.splice(0);
  server.always(undefined);
  return saved;
}

const sentIds = () => server.pushes().flatMap((p) => p.events.map((e) => e.entityId));

it('sends 500 waiting entries in order, once each, in five requests', async () => {
  const saved = await saveOffline();

  online(true);
  expect(await runs.at(-1)).toEqual({ state: 'done' });

  expect(sentIds()).toEqual(saved);
  expect(server.pushes()).toHaveLength(5);
  expect(server.live()).toHaveLength(QUEUED);
  expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
});

it('a connection that drops again halfway: the next one sends the rest, and nothing twice', async () => {
  const saved = await saveOffline();
  // The third batch is saved by the server, but its answer never arrives.
  server.next(undefined);
  server.next(undefined);
  server.next('commit-then-drop');

  online(true);
  expect(await runs.at(-1)).toMatchObject({ state: 'waiting' });
  online(false);
  online(true);
  expect(await runs.at(-1)).toEqual({ state: 'done' });

  // The lost batch goes again under the same ids, and the server knows them.
  expect(sentIds()).toEqual([...saved.slice(0, 300), ...saved.slice(200)]);
  expect(server.live()).toHaveLength(QUEUED);
  expect([...server.entries.values()].every((e) => e.version === 1)).toBe(true);
  expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
});
