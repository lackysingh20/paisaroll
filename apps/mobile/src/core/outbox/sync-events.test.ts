import { track } from '@/core/telemetry/analytics';

import { createSyncEvents } from './sync-events';

jest.mock('@/core/telemetry/analytics', () => ({ track: jest.fn() }));
beforeEach(() => jest.mocked(track).mockClear());

const HOUR = 3_600_000;
/** An outbox whose `pending` events the oldest of which was saved at `oldestPendingAt`. */
function setup(pending: number, oldestPendingAt: number | null, now = 100 * HOUR) {
  const state = { pending, oldestPendingAt, now };
  const events = createSyncEvents({
    status: () => ({ pending: state.pending, oldestPendingAt: state.oldestPendingAt }),
    now: () => state.now,
  });
  return { state, events };
}
const calls = () => jest.mocked(track).mock.calls;

// events.md §4.1.
describe('sync_completed', () => {
  it('once the outbox is empty: how many, how long it took and how long they had waited', () => {
    const { state, events } = setup(3, 90 * HOUR);
    events.before();
    state.now += 45_000;
    state.pending = 0;
    events.after({ state: 'done' });
    expect(calls()).toEqual([
      ['sync_completed', { entries_n: 3, duration_band: '30_59', was_offline_hours: '6_23' }],
    ]);
  });

  it.each([
    [0.5, 'lt_1'],
    [1, '1_5'],
    [6, '6_23'],
    [24, '24_plus'],
  ])('%s hours waited is %s', (hours, band) => {
    const { state, events } = setup(1, (100 - hours) * HOUR);
    events.before();
    state.pending = 0;
    events.after({ state: 'done' });
    expect(calls()[0]![1]).toMatchObject({ was_offline_hours: band });
  });

  it('is not sent when nothing was waiting', () => {
    const { events } = setup(0, null);
    events.before();
    events.after({ state: 'done' });
    expect(calls()).toEqual([]);
  });

  it('counts from the first try, and once, when tries failed or ran together', () => {
    const { state, events } = setup(2, 99.5 * HOUR);
    events.before();
    events.after({ state: 'waiting', retryAt: 0 });
    state.pending = 4;
    events.before();
    events.before();
    state.pending = 0;
    events.after({ state: 'done' });
    events.after({ state: 'done' });
    expect(calls()).toEqual([
      ['sync_completed', { entries_n: 4, duration_band: 'lt_30', was_offline_hours: 'lt_1' }],
    ]);
  });
});

describe('sync_failed', () => {
  it('when the session can no longer sync', () => {
    const { events } = setup(1, 0);
    events.before();
    events.after({ state: 'stopped', reason: 'unauthorized' });
    expect(calls()).toEqual([['sync_failed', { reason: 'auth' }]]);
  });

  it('when the server kept refusing one event and it was set aside', () => {
    const { events } = setup(1, 0);
    events.stuck();
    expect(calls()).toEqual([['sync_failed', { reason: 'server' }]]);
  });

  it('not while it is still going to try again', () => {
    const { events } = setup(1, 0);
    events.before();
    events.after({ state: 'waiting', retryAt: 0 });
    expect(calls()).toEqual([]);
  });
});
