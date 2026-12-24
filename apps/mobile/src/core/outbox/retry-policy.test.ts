/**
 * Offline-sync §11: a server that keeps failing is asked less and less often, whatever it answers
 * and whichever request fails. A table of each request sync makes against each way it can fail.
 */
import { BACKOFF_CAP_MS, RETRY_AFTER_CAP_MS } from './sync';
import {
  answer,
  DAY,
  fakeServer,
  HOUR,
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

async function start(random: () => number) {
  await resetPhones();
  clock = START;
  server = fakeServer({ now: () => clock });
  phone = await startPhone({
    server,
    now: () => clock,
    wait: (until) => (clock = until),
    random,
  });
  phone.store.createEntry(spend(24_000));
  phone.store.queueDeposit({
    id: KEY,
    goalId: GOAL,
    amountPaise: 50_000,
    depositDate: '2026-12-05',
    recordedAt: clock,
  });
}
beforeEach(() => start(() => 0.5));
afterEach(() => phone.kill());

const isPush = (r: SentRequest) => r.method === 'POST' && r.path === '/entries';
const isDeposit = (r: SentRequest) => r.path.endsWith('/deposits');
const isPull = (r: SentRequest) => r.method === 'GET';

const REQUESTS: [string, (r: SentRequest) => boolean][] = [
  ['push', isPush],
  ['goal deposit', isDeposit],
  ['pull', isPull],
];
const FAILURES: [string, () => Fault][] = [
  ['no connection', () => 'network'],
  ['the answer is lost', () => 'commit-then-drop'],
  ['500', () => answer(500)],
  ['502', () => answer(502)],
  ['429', () => answer(429)],
  ['503', () => answer(503)],
  ['429, Retry-After: 0', () => answer(429, { 'Retry-After': '0' })],
  ['503, Retry-After: 0', () => answer(503, { 'Retry-After': '0' })],
  [
    '503, Retry-After: a time that has passed',
    () => answer(503, { 'Retry-After': new Date(clock - HOUR).toUTCString() }),
  ],
];
const TABLE = REQUESTS.flatMap(([request, which]) =>
  FAILURES.map(([failure, fault]) => [request, failure, which, fault] as const),
);

/** Syncs the moment each wait ends, for `ms`; returns how many requests that took. */
async function requestsIn(ms: number) {
  const until = clock + ms;
  while (clock < until) {
    const outcome = await phone.engine.sync();
    if (outcome.state !== 'waiting') return server.requests.length;
    clock = outcome.retryAt;
    if (server.requests.length > 500) throw new Error('hammers the api');
  }
  return server.requests.length;
}

describe('a server that fails for an hour', () => {
  it.each(TABLE)('%s, %s: few requests, further and further apart', async (_, __, which, fault) => {
    server.always((r) => (which(r) ? fault() : undefined));
    // Half of 4, 8, 16 … s up to the 5-minute cap: about 7 tries, then one every 2.5 minutes; and
    // at most two requests that work before the one that fails.
    expect(await requestsIn(HOUR)).toBeLessThan(40);
  });

  it('410 to every push: each full pull works, and the waits still grow', async () => {
    server.always((r) => (isPush(r) ? answer(410, {}, 'cursor_expired') : undefined));
    expect(await requestsIn(HOUR)).toBeLessThan(120); // three requests each time
  });

  it('a full pull that breaks off at its second page: the waits still grow', async () => {
    expect((await phone.drain()).state).toBe('done');
    for (const n of [1, 2, 3]) phone.store.createEntry(spend(n * 1_000));
    expect((await phone.drain()).state).toBe('done');
    server.setPageSize(1);
    server.restore([]); // the epoch went up: 410 to the saved cursor, then everything again
    const sent = server.requests.length;
    let page = 0;
    server.always((r) => {
      if (!isPull(r)) return undefined;
      page = (page + 1) % 3; // 410, first page, second page
      return page === 0 ? answer(500) : undefined;
    });
    expect((await requestsIn(HOUR)) - sent).toBeLessThan(100);
  });
});

it.each(
  REQUESTS.flatMap(([name, which]) => [
    [name, '500', which, () => answer(500)] as const,
    [name, 'Retry-After: 60', which, () => answer(503, { 'Retry-After': '60' })] as const,
  ]),
)('%s, %s: phones that failed together don’t come back together', async (_, __, which, fault) => {
  const waits = new Set<number>();
  for (const random of [0.1, 0.4, 0.9]) {
    phone.kill();
    await start(() => random);
    server.always((r) => (which(r) ? fault() : undefined));
    const outcome = await phone.engine.sync();
    if (outcome.state === 'waiting') waits.add(outcome.retryAt - clock);
  }
  expect(waits.size).toBe(3);
  expect(Math.max(...waits)).toBeLessThanOrEqual(BACKOFF_CAP_MS);
});

it.each(REQUESTS)(
  '%s: a Retry-After of months doesn’t switch sync off until then',
  async (_, which) => {
    server.always((r) =>
      which(r) ? answer(503, { 'Retry-After': String((90 * DAY) / 1000) }) : undefined,
    );
    expect(await phone.engine.sync()).toEqual({
      state: 'waiting',
      retryAt: clock + RETRY_AFTER_CAP_MS + 2_000,
    });
    server.always();
    clock += RETRY_AFTER_CAP_MS + 2_000;
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
  },
);
