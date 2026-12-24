/**
 * The phone's clock is wrong by 10 minutes or a day (offline-sync.md §9). The date on an entry is
 * the phone's; the day the streak counts is the server's, whatever the phone says. A date the server
 * hasn't reached yet is refused, kept on the phone, and saved once the user puts the date right.
 */
import {
  DAY,
  fakeServer,
  istDay,
  MINUTE,
  resetPhones,
  spend,
  startPhone,
  type FakeServer,
  type Phone,
} from './testing/sync-harness';

const ist = (local: string) => Date.parse(`${local}+05:30`);

let time: number;
let skew: number;
let server: FakeServer;
let phone: Phone;
const phoneClock = () => time + skew;

beforeEach(async () => {
  await resetPhones();
  time = ist('2026-12-15T12:00:00');
  skew = 0;
  server = fakeServer({ now: () => time });
  phone = await startPhone({ server, now: phoneClock, wait: (until) => (time = until - skew) });
});
afterEach(() => phone.kill());

/** [the phone's clock, the real time, the phone's date, the real date] */
const CLOCKS: [string, number, string, string, string][] = [
  ['a day slow', -DAY, '2026-12-15T12:00:00', '2026-12-14', '2026-12-15'],
  ['a day fast', DAY, '2026-12-15T12:00:00', '2026-12-16', '2026-12-15'],
  ['10 minutes slow', -10 * MINUTE, '2026-12-15T12:00:00', '2026-12-15', '2026-12-15'],
  ['10 minutes fast', 10 * MINUTE, '2026-12-15T12:00:00', '2026-12-15', '2026-12-15'],
  [
    '10 minutes slow, just after midnight',
    -10 * MINUTE,
    '2026-12-15T00:05:00',
    '2026-12-14',
    '2026-12-15',
  ],
  [
    '10 minutes fast, just before midnight',
    10 * MINUTE,
    '2026-12-15T23:55:00',
    '2026-12-16',
    '2026-12-15',
  ],
];

describe.each(CLOCKS)('%s', (_, wrong, realTime, phoneDay, realDay) => {
  beforeEach(() => {
    time = ist(realTime);
    skew = wrong;
    expect([istDay(phoneClock()), istDay(time)]).toEqual([phoneDay, realDay]);
  });
  const tooEarly = phoneDay > realDay;

  it('a spend: logged on the real day, and never lost', async () => {
    const { id } = phone.store.createEntry(spend(24_000, phoneDay));
    await phone.drain();
    if (tooEarly) {
      expect(server.live()).toEqual([]);
      expect(phone.store.getEntry(id)).toMatchObject({
        amountPaise: 24_000,
        syncState: 'rejected',
        rejectCode: 'entry_date_in_future',
      });
      phone.store.updateEntry(id, { entryDate: realDay });
      await phone.drain();
    }
    expect(phone.store.getEntry(id)!.syncState).toBe('synced');
    expect(server.live()).toMatchObject([
      { id, loggedOn: realDay, fields: { entryDate: tooEarly ? realDay : phoneDay } },
    ]);
  });

  it('saved offline and synced an hour later: the save time is the real one', async () => {
    const savedAt = time;
    const { id } = phone.store.createEntry(spend(24_000, realDay));
    server.next('network');
    await phone.engine.sync();
    time += 60 * MINUTE;
    await phone.drain();
    expect(server.entries.get(id)).toMatchObject({
      occurredAtCorrected: savedAt,
      fields: { entryDate: realDay },
    });
    // Up to 10 minutes off, the phone's save time counts; beyond that, the day it arrived.
    const trusted = Math.abs(wrong) <= 10 * MINUTE;
    expect(server.entries.get(id)!.loggedOn).toBe(trusted ? realDay : istDay(time));
  });

  it('"No spend today" counts only for the real day', async () => {
    phone.store.markNoSpend(phoneDay);
    await phone.drain();
    const counts = phoneDay === realDay;
    expect([...server.marks.keys()]).toEqual(counts ? [realDay] : []);
    expect(phone.store.noSpendSyncState(phoneDay)).toBe(counts ? 'synced' : 'rejected');
  });
});

it('the clock jumps a day forward and back while changes wait: each is saved once, in order', async () => {
  const { id } = phone.store.createEntry(spend(10_000, '2026-12-15'));
  server.next('commit-then-drop');
  await phone.engine.sync();
  skew = DAY;
  phone.store.updateEntry(id, { amountPaise: 20_000 });
  await phone.engine.sync();
  skew = -DAY;
  phone.store.updateEntry(id, { amountPaise: 30_000 });
  expect(await phone.drain()).toEqual({ state: 'done' });
  expect(server.live()).toMatchObject([{ id, fields: { amountPaise: 30_000 } }]);
  expect(phone.store.status()).toMatchObject({ pending: 0, rejected: 0, stuck: 0 });
});
