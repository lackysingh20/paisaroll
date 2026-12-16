import { pickContextCard, type ContextInput } from './model/context-card';

const NOW = Date.UTC(2026, 11, 10, 6, 0);
const DAY = 86_400_000;
const NONE: ContextInput = {
  nowMs: NOW,
  latestRead: null,
  readOpened: false,
  checkin: null,
  streak: { current: 3, best: 3, todayLogged: true },
  levelDown: false,
  freezeIntroSeen: true,
};
const READ = { cycleStart: '2026-11-01', createdAt: new Date(NOW - 2 * DAY).toISOString() };
const CHECKIN = { id: 'c1', completedAt: null };

describe('pickContextCard (journeys §4: one at a time, highest first)', () => {
  it('nothing due: no card (the insight shows instead)', () => {
    expect(pickContextCard(NONE)).toBeNull();
  });

  it('priority: monthly read > check-in > fresh start > level down > freeze intro', () => {
    const all: ContextInput = {
      ...NONE,
      latestRead: READ,
      checkin: CHECKIN,
      streak: { current: 0, best: 9, todayLogged: false },
      levelDown: true,
      freezeIntroSeen: false,
    };
    expect(pickContextCard(all)?.kind).toBe('monthlyRead');
    expect(pickContextCard({ ...all, latestRead: null })?.kind).toBe('checkin');
    expect(pickContextCard({ ...all, latestRead: null, checkin: null })?.kind).toBe('freshStart');
    expect(
      pickContextCard({ ...all, latestRead: null, checkin: null, streak: NONE.streak })?.kind,
    ).toBe('levelDown');
  });

  it('monthly read: until opened, or 7 days', () => {
    expect(pickContextCard({ ...NONE, latestRead: READ, readOpened: true })).toBeNull();
    const old = { ...READ, createdAt: new Date(NOW - 7 * DAY - 1).toISOString() };
    expect(pickContextCard({ ...NONE, latestRead: old })).toBeNull();
    expect(pickContextCard({ ...NONE, latestRead: READ })).toEqual({
      kind: 'monthlyRead',
      cycleStart: '2026-11-01',
    });
  });

  it('check-in: until completed', () => {
    expect(
      pickContextCard({ ...NONE, checkin: { id: 'c1', completedAt: READ.createdAt } }),
    ).toBeNull();
    expect(pickContextCard({ ...NONE, checkin: CHECKIN })).toEqual({ kind: 'checkin', id: 'c1' });
  });

  it('fresh start: a streak that reset, until the first entry of the new one', () => {
    const reset = { current: 0, best: 5, todayLogged: false };
    expect(pickContextCard({ ...NONE, streak: reset })?.kind).toBe('freshStart');
    expect(pickContextCard({ ...NONE, streak: { ...reset, todayLogged: true } })).toBeNull();
    expect(
      pickContextCard({ ...NONE, streak: { current: 0, best: 0, todayLogged: false } }),
    ).toBeNull();
  });

  it('freeze intro: from a 7-day streak, once (the account moment); unknown → not shown', () => {
    const seven = { current: 7, best: 7, todayLogged: true };
    expect(pickContextCard({ ...NONE, streak: seven, freezeIntroSeen: false })?.kind).toBe(
      'freezeIntro',
    );
    expect(
      pickContextCard({ ...NONE, streak: { ...seven, current: 6 }, freezeIntroSeen: false }),
    ).toBeNull();
    expect(pickContextCard({ ...NONE, streak: seven, freezeIntroSeen: true })).toBeNull();
    expect(pickContextCard({ ...NONE, streak: seven, freezeIntroSeen: null })).toBeNull();
  });
});
