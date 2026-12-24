/**
 * What sync does with each failure (offline-sync.md §6, §11): try again with the documented
 * back-off, wait as told, or stop and keep the change. Nothing is sent in an endless loop.
 */
import { TransportError } from '@/core/api/errors';
import { entries } from '@/core/db';

import { BACKOFF_CAP_MS, POISON_AFTER } from './sync';
import {
  answer,
  fakeServer,
  MINUTE,
  resetPhones,
  spend,
  startPhone,
  type Fault,
  type FakeServer,
  type Phone,
  type SentRequest,
} from './testing/sync-harness';

const START = Date.parse('2026-12-05T08:00:00.000Z');
const GOAL = '0193a1b2-0000-7000-8000-000000000001';
const KEY = '0193a1b2-0000-4000-8000-000000000001';

let clock: number;
let server: FakeServer;
let phone: Phone;
/** Requests in one sync call before a test gives up on it: a loop would never return. */
const TOO_MANY = 200;

beforeEach(async () => {
  await resetPhones();
  clock = START;
  server = fakeServer({ now: () => clock });
  const fetch = async (request: Request) => {
    if (server.requests.length > TOO_MANY) throw new Error('endless loop');
    return server.fetch(request);
  };
  phone = await startPhone({
    server: { fetch },
    now: () => clock,
    wait: (until) => (clock = until),
  });
});
afterEach(() => phone.kill());

const isPush = (r: SentRequest) => r.method === 'POST' && r.path === '/entries';
const isPull = (r: SentRequest) => r.method === 'GET';
const isDeposit = (r: SentRequest) => r.path.endsWith('/deposits');
const eventIds = () => server.pushes().map((p) => p.events.map((e) => e.eventId));

const queueDeposit = () =>
  phone.store.queueDeposit({
    id: KEY,
    goalId: GOAL,
    amountPaise: 50_000,
    depositDate: '2026-12-05',
    recordedAt: clock,
  });

/** Syncs `times` times, moving to each retry time; returns the waits. */
async function waits(times: number) {
  const out: number[] = [];
  for (let i = 0; i < times; i += 1) {
    const outcome = await phone.engine.sync();
    if (outcome.state !== 'waiting') throw new Error(`expected to wait, got ${outcome.state}`);
    out.push(outcome.retryAt - clock);
    clock = outcome.retryAt;
  }
  return out;
}

describe('a failure that may pass: the same events again, after the back-off', () => {
  it.each<[string, () => Fault]>([
    ['500', () => answer(500)],
    ['502', () => answer(502)],
    ['no connection', () => 'network'],
    ['503 without Retry-After', () => answer(503)],
    ['429 without Retry-After', () => answer(429)],
  ])('%s', async (_name, fault) => {
    const { id } = phone.store.createEntry(spend(24_000));
    server.always((r) => (isPush(r) ? fault() : undefined));
    // random() is 0.5: half of min(5 min, 2 s × 2^attempt).
    expect(await waits(3)).toEqual([2_000, 4_000, 8_000]);
    server.always();
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
    expect(new Set(eventIds().flat()).size).toBe(1);
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
    expect(server.live()).toHaveLength(1);
  });

  it('a timeout', async () => {
    phone.store.createEntry(spend(24_000));
    server.next(() => {
      throw new TransportError('timeout');
    });
    expect(await waits(1)).toEqual([2_000]);
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
    expect(eventIds()[1]).toEqual(eventIds()[0]);
  });

  it('stays between 0 and the cap, whatever the random number is', async () => {
    for (const random of [0, 0.999_999]) {
      phone.kill();
      await resetPhones();
      phone = await startPhone({
        server,
        now: () => clock,
        wait: (until) => (clock = until),
        random: () => random,
      });
      phone.store.createEntry(spend(24_000));
      server.always(() => 'network');
      for (const wait of await waits(12)) {
        expect(wait).toBeGreaterThanOrEqual(0);
        expect(wait).toBeLessThanOrEqual(BACKOFF_CAP_MS);
      }
    }
  });
});

describe('Retry-After always wins', () => {
  const inOneHour = () => new Date(clock + 60 * MINUTE).toUTCString();
  it.each<[string, (r: SentRequest) => boolean]>([
    ['a push', isPush],
    ['a goal deposit', isDeposit],
    ['a pull', isPull],
  ])('%s: seconds, or a date, on 429 and 503', async (_name, which) => {
    phone.store.createEntry(spend(24_000));
    queueDeposit();
    let next: () => Fault = () => answer(429, { 'Retry-After': '90' });
    server.always((r) => (which(r) ? next() : undefined));
    expect(await waits(1)).toEqual([92_000]); // what was asked, and the back-off
    next = () => answer(503, { 'Retry-After': inOneHour() });
    expect(await waits(1)).toEqual([60 * MINUTE + 4_000]); // longer than the back-off's own cap
    server.always();
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
    expect(server.live()).toHaveLength(1);
    expect(server.deposits.size).toBe(1);
  });

  it('nothing is sent before then', async () => {
    phone.store.createEntry(spend(24_000));
    server.next(answer(429, { 'Retry-After': '90' }));
    await phone.engine.sync();
    clock += 89_999;
    expect((await phone.engine.sync()).state).toBe('waiting');
    expect(server.requests).toHaveLength(1);
  });
});

describe('a failure that will never pass: it stops, and the change is kept', () => {
  /** The server refuses every request with this event in it. */
  const refuseBatchesWith = (id: string, status: number) =>
    server.always((r) =>
      isPush(r) && r.events.some((e) => e.entityId === id) ? answer(status) : undefined,
    );

  it.each([400, 404, 422])(
    '%i: only the bad event is set aside, the others go, and then it is quiet',
    async (status) => {
      const good = [1, 2, 3].map((n) => phone.store.createEntry(spend(n * 1_000)));
      const bad = phone.store.createEntry(spend(9_000));
      good.push(phone.store.createEntry(spend(4_000)));
      refuseBatchesWith(bad.id, status);

      expect(await phone.drain()).toEqual({ state: 'done' });
      expect(phone.store.status()).toMatchObject({ pending: 0, stuck: 1 });
      expect(phone.onStuck).toHaveBeenCalledTimes(1);
      expect(good.every((e) => phone.store.getEntry(e.id)!.syncState === 'synced')).toBe(true);
      // Kept, and still shown as saved on this phone.
      expect(phone.store.getEntry(bad.id)).toMatchObject({
        amountPaise: 9_000,
        syncState: 'pending',
      });

      const sent = server.pushes().length;
      clock += 60 * MINUTE;
      await phone.engine.sync();
      expect(server.pushes()).toHaveLength(sent);
    },
  );

  it.each([400, 404, 409, 422])(
    'a goal deposit answered %i: refused, with the reason',
    async (s) => {
      queueDeposit();
      server.next(answer(s, {}, 'goal_not_active'));
      expect(await phone.drain()).toEqual({ state: 'done' });
      expect(phone.store.queuedDeposits()).toMatchObject([
        { id: KEY, syncState: 'rejected', rejectCode: 'goal_not_active' },
      ]);
      await phone.engine.sync();
      expect(server.requests.filter(isDeposit)).toHaveLength(1);
    },
  );
});

describe('answers that make no sense never start a loop', () => {
  const withoutResults = () =>
    Response.json({
      serverTime: new Date(clock).toISOString(),
      results: [],
      authoritative: { streak: {}, coins: {} },
    });

  it('an answer that leaves an event out: again after the back-off, then set aside', async () => {
    const { id } = phone.store.createEntry(spend(24_000));
    server.always((r) => (isPush(r) ? withoutResults() : undefined));
    expect(await waits(1)).toEqual([2_000]);
    expect(server.pushes()).toHaveLength(1);

    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(server.pushes()).toHaveLength(POISON_AFTER);
    expect(phone.store.status()).toMatchObject({ pending: 0, stuck: 1 });
    expect(phone.store.getEntry(id)!.syncState).toBe('pending');
  });

  it('left out once: it syncs on the next try', async () => {
    const { id } = phone.store.createEntry(spend(24_000));
    server.next(withoutResults());
    expect(await phone.drain()).toEqual({ state: 'done' });
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
    expect(server.pushes()).toHaveLength(2);
  });

  it('410 to every push: one resync, then the back-off', async () => {
    phone.store.createEntry(spend(24_000));
    server.always((r) => (isPush(r) ? answer(410, {}, 'cursor_expired') : undefined));
    expect(await waits(1)).toEqual([2_000]);
    expect(server.pushes()).toHaveLength(2);
    server.always();
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
    expect(server.live()).toHaveLength(1);
  });

  it('the phone fails to save an answer: the next sync sends it again, without a relaunch', async () => {
    const { id } = phone.store.createEntry(spend(24_000));
    // E.g. a full disk: the write fails once.
    jest.spyOn(phone.db, 'transaction').mockImplementationOnce(() => {
      throw new Error('database or disk is full');
    });
    await expect(phone.engine.sync()).rejects.toThrow('full');
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
    expect(eventIds()[1]).toEqual(eventIds()[0]);
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
    expect(phone.db.select().from(entries).all()).toHaveLength(1);
  });
});
