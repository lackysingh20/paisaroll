import { localDate } from '@paisaroll/engine';

import { whatChanged, type Visit } from './model/what-changed';

const TODAY = localDate('2026-12-10');
const USER = 'u1';
const prev: Visit = {
  userId: USER,
  day: '2026-12-09',
  coins: 100,
  streak: 5,
  pendingIds: ['a', 'b', 'c'],
};
const synced = (ids: string[]) => (id: string) => ids.includes(id);

describe('whatChanged (I06, journeys AR3)', () => {
  it('first visit or another account: no line', () => {
    const now = { userId: USER, coins: 120, streak: 6 };
    expect(whatChanged(null, now, TODAY, synced([]))).toBeNull();
    expect(whatChanged({ ...prev, userId: 'u2' }, now, TODAY, synced([]))).toBeNull();
  });

  it('nothing changed: no line (never "Nothing new")', () => {
    expect(
      whatChanged(prev, { userId: USER, coins: 100, streak: 5 }, TODAY, synced([])),
    ).toBeNull();
  });

  it('since yesterday: spends synced · streak · coins, in that order', () => {
    expect(
      whatChanged(prev, { userId: USER, coins: 105, streak: 6 }, TODAY, synced(['a', 'c'])),
    ).toEqual({ since: 'yesterday', synced: 2, streak: 6, coins: 5 });
  });

  it('older or same-day visits say "since your last visit"', () => {
    const now = { userId: USER, coins: 110, streak: 5 };
    expect(whatChanged({ ...prev, day: '2026-12-01' }, now, TODAY, synced([]))?.since).toBe(
      'lastVisit',
    );
    expect(whatChanged({ ...prev, day: '2026-12-10' }, now, TODAY, synced([]))?.since).toBe(
      'lastVisit',
    );
  });

  it('only good news: coins spent or a streak reset are not mentioned (no shame)', () => {
    expect(whatChanged(prev, { userId: USER, coins: 80, streak: 0 }, TODAY, synced([]))).toBeNull();
    expect(whatChanged(prev, { userId: USER, coins: 80, streak: 0 }, TODAY, synced(['b']))).toEqual(
      { since: 'yesterday', synced: 1, streak: null, coins: null },
    );
  });

  it('unknown coins or streak (not loaded) are left out', () => {
    expect(whatChanged(prev, { userId: USER, coins: null, streak: 7 }, TODAY, synced([]))).toEqual({
      since: 'yesterday',
      synced: 0,
      streak: 7,
      coins: null,
    });
  });
});
