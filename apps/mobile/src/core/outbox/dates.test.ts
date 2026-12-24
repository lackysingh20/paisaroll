/**
 * Wrong phone clocks and syncs after midnight (offline-sync.md §5.1, §9). Days are IST: an entry
 * keeps the date it was saved with, and the streak counts it on the day it was logged. The server
 * here follows the api's rules (testing/sync-harness.ts); api `streaks.test.ts` checks the real ones.
 */
import { BACKOFF_CAP_MS } from './sync';
import {
  answer,
  DAY,
  fakeServer,
  HOUR,
  istDay,
  MINUTE,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

/** A time in India, as an instant. */
const ist = (local: string) => Date.parse(`${local}+05:30`);

/** The real time, which the server's clock shows. */
let time: number;
/** How far the phone's clock is ahead of it. */
let skew: number;
let server: FakeServer;
let phone: Phone;

const phoneClock = () => time + skew;

beforeEach(async () => {
  await resetPhones();
  time = ist('2026-12-05T12:00:00');
  skew = 0;
  server = fakeServer({ now: () => time });
  phone = await startPhone({
    server,
    now: phoneClock,
    wait: (until) => (time = until - skew),
  });
});
afterEach(() => phone.kill());

/** Adds a spend for today, by the phone's clock, as the form does. */
const saveToday = () => phone.store.createEntry(spend(24_000, istDay(phoneClock())));
const onServer = (id: string) => server.entries.get(id)!;

describe('saved before midnight IST, synced after it', () => {
  it.each([
    ['2026-12-05T23:59:59', '2026-12-05'],
    ['2026-12-06T00:00:00', '2026-12-06'],
  ])('saved at %s: dated and logged on %s', async (savedAt, day) => {
    time = ist(savedAt);
    const { id } = saveToday();
    time = ist('2026-12-06T00:20:00');
    await phone.drain();
    expect(onServer(id)).toMatchObject({ fields: { entryDate: day }, loggedOn: day });
    expect(phone.store.getEntry(id)).toMatchObject({ entryDate: day, syncState: 'synced' });
  });

  it('it is still the evening before in UTC: the IST day counts', async () => {
    time = Date.parse('2026-12-05T19:00:00Z'); // 6 Dec, 00:30 IST
    const { id } = saveToday();
    await phone.drain();
    expect(onServer(id)).toMatchObject({
      fields: { entryDate: '2026-12-06' },
      loggedOn: '2026-12-06',
    });
  });

  it('retried across midnight: the save time goes with it, not the time it was sent', async () => {
    time = ist('2026-12-05T23:58:00');
    const { id } = saveToday();
    server.next('network');
    await phone.engine.sync();
    time = ist('2026-12-06T07:00:00');
    await phone.drain();
    expect(onServer(id)).toMatchObject({
      occurredAt: ist('2026-12-05T23:58:00'),
      loggedOn: '2026-12-05',
    });
  });

  it('"No spend today" at 23:58 counts for that day', async () => {
    time = ist('2026-12-05T23:58:00');
    phone.store.markNoSpend('2026-12-05');
    time = ist('2026-12-06T07:00:00');
    await phone.drain();
    expect([...server.marks.keys()]).toEqual(['2026-12-05']);
    expect(phone.store.noSpendSyncState('2026-12-05')).toBe('synced');
  });

  it('more than 48 hours later: dated the day it was made, logged the day it arrived', async () => {
    const { id } = saveToday();
    phone.store.markNoSpend('2026-12-04');
    time += 48 * HOUR + MINUTE;
    await phone.drain();
    expect(onServer(id)).toMatchObject({
      fields: { entryDate: '2026-12-05' },
      loggedOn: '2026-12-07',
    });
    // Too late to be "today" by then: refused, and it says so.
    expect(phone.store.noSpendSyncState('2026-12-04')).toBe('rejected');
  });
});

describe('across salary day (CL 63)', () => {
  beforeEach(() => (time = ist('2026-12-31T23:50:00')));

  it('synced in the first 7 days of the new cycle: accepted, on the day it was made', async () => {
    const { id } = saveToday();
    time = ist('2027-01-07T23:59:00');
    await phone.drain();
    expect(onServer(id).fields.entryDate).toBe('2026-12-31');
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
  });

  it('synced on the 8th day: refused with the reason, and kept on the phone', async () => {
    const { id } = saveToday();
    time = ist('2027-01-08T00:01:00');
    await phone.drain();
    expect(server.live()).toEqual([]);
    expect(phone.store.getEntry(id)).toMatchObject({
      entryDate: '2026-12-31',
      syncState: 'rejected',
      rejectCode: 'cycle_closed',
    });
  });
});

describe('the phone’s clock is wrong', () => {
  it.each([-5 * HOUR, 5 * HOUR])('by %i ms: the server has the real save time', async (wrong) => {
    skew = wrong;
    const savedAt = time;
    const { id } = saveToday();
    time += 40 * MINUTE; // offline
    await phone.drain();
    expect(onServer(id)).toMatchObject({
      occurredAt: savedAt + wrong,
      occurredAtCorrected: savedAt,
      fields: { entryDate: '2026-12-05' },
      loggedOn: '2026-12-05',
    });
  });

  it('5 hours slow, just after midnight: dated by the phone, logged on the real day', async () => {
    time = ist('2026-12-06T00:30:00');
    skew = -5 * HOUR;
    const { id } = saveToday();
    await phone.drain();
    expect(onServer(id)).toMatchObject({
      fields: { entryDate: '2026-12-05' },
      loggedOn: '2026-12-06',
    });
  });

  it('a day fast: a date that hasn’t come yet is refused with the reason, then Fix works', async () => {
    skew = DAY;
    const { id } = saveToday();
    await phone.drain();
    expect(phone.store.getEntry(id)).toMatchObject({
      entryDate: '2026-12-06',
      syncState: 'rejected',
      rejectCode: 'entry_date_in_future',
    });
    phone.store.updateEntry(id, { entryDate: '2026-12-05' });
    await phone.drain();
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
    expect(onServer(id).loggedOn).toBe('2026-12-05');
  });

  it('put right between the save and the sync: never later than it arrived', async () => {
    skew = 5 * HOUR;
    const { id } = saveToday();
    skew = 0;
    time += MINUTE;
    await phone.drain();
    expect(onServer(id)).toMatchObject({ occurredAtCorrected: time, loggedOn: '2026-12-05' });
  });
});

describe('the phone’s clock is put back while a retry waits', () => {
  it.each([
    ['the back-off', () => 'network' as const, BACKOFF_CAP_MS],
    ['Retry-After', () => answer(429, { 'Retry-After': '30' }), 30_000],
  ])('%s: sync waits no longer than it was going to', async (_name, fault, longest) => {
    skew = 6 * HOUR;
    const { id } = saveToday();
    server.next(fault());
    expect((await phone.engine.sync()).state).toBe('waiting');
    skew = 0; // the user turns on automatic time
    time += longest;
    expect(await phone.engine.sync()).toEqual({ state: 'done' });
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
  });
});
