/**
 * Sync on a bad network (offline-sync §11; journeys J12 step 6: "Back online: sync runs within 2 s"):
 * Wi-Fi with no internet behind it, a connection that comes and goes, and airplane mode in the
 * middle of a request. The real engine and scheduler run together against a stand-in server.
 */
import { startScheduler, type Scheduler } from './scheduler';
import {
  answer,
  fakeServer,
  HOUR,
  MINUTE,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const NOON = Date.parse('2026-12-10T06:30:00.000Z');
const TODAY = '2026-12-10';
const EMPTY = { pending: 0, rejected: 0, stuck: 0 };

let server: FakeServer;
let phone: Phone;
let scheduler: Scheduler;
let setOnline: (online: boolean) => void;
let setActive: (active: boolean) => void;

/** Starts the scheduler, as the app does at launch. */
async function launch() {
  scheduler = startScheduler({
    sync: (options) => phone.engine.sync(options),
    now: Date.now,
    subscribeAppState: (callback) => {
      setActive = callback;
      return () => undefined;
    },
    subscribeOnline: (callback) => {
      setOnline = callback;
      return () => undefined;
    },
  });
  await pass(0);
}

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const offline = () => server.always(() => 'network');
const online = () => server.always();
const add = (amountPaise: number) => {
  phone.store.createEntry(spend(amountPaise, TODAY));
  scheduler.changed();
};

beforeEach(async () => {
  jest.useFakeTimers({ now: NOON });
  await resetPhones();
  server = fakeServer({ now: Date.now });
  phone = await startPhone({
    server,
    now: Date.now,
    wait: () => undefined,
    random: () => 0.999, // the longest waits
  });
});

afterEach(() => {
  scheduler.stop();
  phone.kill();
  jest.useRealTimers();
});

describe('back online', () => {
  it('syncs within 2 seconds, however long the back-off had grown', async () => {
    await launch();
    setOnline(false);
    offline();
    add(10_000);
    await pass(HOUR);
    expect(server.live()).toHaveLength(0);

    online();
    setOnline(true);
    await pass(2_000);

    expect(server.live()).toHaveLength(1);
    expect(phone.store.status()).toMatchObject(EMPTY);
  });

  it('syncs within 2 seconds when the app was opened offline', async () => {
    // The phone reports changes only, so an app opened offline never hears "offline".
    offline();
    phone.store.createEntry(spend(10_000, TODAY));
    await launch();
    await pass(HOUR);

    online();
    setOnline(true);
    await pass(2_000);

    expect(server.live()).toHaveLength(1);
  });

  it('syncs when the user comes back to the app, e.g. after signing in to the Wi-Fi', async () => {
    await launch();
    offline();
    add(10_000);
    await pass(HOUR);
    setActive(false);
    online();

    setActive(true); // no connection event: the phone was "connected" all along
    await pass(2_000);

    expect(server.live()).toHaveLength(1);
  });

  it('still waits as long as the server asked', async () => {
    await launch();
    server.next(answer(503, { 'Retry-After': '600' }));
    add(10_000);
    await pass(3_000);
    const sent = server.requests.length;

    setOnline(false);
    setOnline(true);
    setActive(true);
    await pass(9 * MINUTE);
    expect(server.requests).toHaveLength(sent);

    await pass(MINUTE + 4_000); // and the back-off's own few seconds
    expect(server.live()).toHaveLength(1);
  });

  it('still backs off from a server that keeps failing', async () => {
    await launch();
    server.always(() => answer(500));
    add(10_000);
    await pass(3_000);
    const sent = server.requests.length;

    setOnline(false);
    setOnline(true);
    await pass(100);

    expect(server.requests).toHaveLength(sent);
  });

  it('tries a last time before signing out', async () => {
    await launch();
    offline();
    add(10_000);
    await pass(HOUR);
    online();

    await scheduler.flush();

    expect(phone.store.status()).toMatchObject(EMPTY);
  });
});

describe('Wi-Fi with no internet (a sign-in page in the way)', () => {
  const page = () =>
    new Response('<html>Sign in to Wi-Fi</html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });

  it('never takes the sign-in page for an answer', async () => {
    await launch();
    server.always(page);
    add(10_000);
    phone.store.queueDeposit({
      ...{ id: 'deposit-1', goalId: 'trip', amountPaise: 50_000 },
      ...{ depositDate: TODAY, recordedAt: NOON },
    });
    await pass(HOUR);

    expect(phone.store.status()).toMatchObject({ pending: 2, rejected: 0, stuck: 0 });

    online();
    setOnline(false); // isInternetReachable turns true once the user has signed in
    setOnline(true);
    await pass(2_000);

    expect(server.live()).toHaveLength(1);
    expect(server.deposits.size).toBe(1);
    expect(phone.store.status()).toMatchObject(EMPTY);
  });
});

describe('a connection that comes and goes', () => {
  it('saves everything once', async () => {
    await launch();
    for (let i = 1; i <= 20; i += 1) {
      setOnline(false);
      offline();
      add(i * 1_000);
      await pass(700);
      online();
      // Every third time the answer is lost on the way back.
      if (i % 3 === 0) server.next('commit-then-drop');
      setOnline(true);
      await pass(300);
    }
    await pass(10_000);

    expect(server.live().map((e) => e.fields.amountPaise)).toEqual(
      Array.from({ length: 20 }, (_, i) => (i + 1) * 1_000),
    );
    expect(phone.store.status()).toMatchObject(EMPTY);
  });

  it('sends nothing extra when there is nothing to retry', async () => {
    await launch();
    const sent = server.requests.length;
    for (let i = 0; i < 10; i += 1) setOnline(true);
    await pass(2_000);
    expect(server.requests).toHaveLength(sent);
  });
});

describe('airplane mode in the middle of a request', () => {
  it.each([
    ['before the server got it', 'network'],
    ['after the server saved it', 'commit-then-drop'],
  ] as const)('keeps the change and saves it once: %s', async (_, fault) => {
    await launch();
    server.next(fault);
    server.next('network');
    add(10_000);
    await pass(2_000);
    setOnline(false);
    offline();
    expect(phone.store.status()).toMatchObject({ pending: 1 });
    await pass(HOUR);

    online();
    setOnline(true);
    await pass(2_000);

    expect(server.entries.size).toBe(1);
    expect(phone.store.status()).toMatchObject(EMPTY);
  });

  it('tries again at once when the connection returns before the lost request gives up', async () => {
    let giveUp = () => undefined as void;
    const lostFirst = {
      fetch: (request: Request) => {
        if (server.requests.length > 0) return server.fetch(request);
        server.requests.push({ method: request.method, path: '', events: [], key: null });
        return new Promise<Response>((_, reject) => {
          giveUp = () => reject(new TypeError('timeout'));
        });
      },
    };
    phone.kill();
    phone = await startPhone({ server: lostFirst, now: Date.now, wait: () => undefined });
    phone.store.createEntry(spend(10_000, TODAY));
    await launch();
    setOnline(false);
    setOnline(true);
    await pass(100);
    expect(server.live()).toHaveLength(0);

    giveUp();
    await pass(0);

    expect(server.live()).toHaveLength(1);
  });
});
