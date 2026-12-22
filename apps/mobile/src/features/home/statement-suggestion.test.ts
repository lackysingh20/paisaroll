import { addDays, localDate } from '@paisaroll/engine';

import { pickContextCard, type ContextInput } from './model/context-card';
import { statementSuggestionDue, type SuggestionInput } from './model/statement-suggestion';

/** Day 1 of the tracker. */
const START = localDate('2026-12-01');
const onDay = (n: number) => addDays(START, n - 1);
const SPARSE: SuggestionInput = {
  today: onDay(10),
  trackingSince: START,
  loggedDays: 3,
  lastShown: null,
};

// conflict-log 89: tracker days 8–21, fewer than 4 of the last 7 days logged, once per 30 days.
describe('statementSuggestionDue (I05)', () => {
  it.each([
    [7, false],
    [8, true],
    [21, true],
    [22, false],
  ])('tracker day %i → %s', (day, due) => {
    expect(statementSuggestionDue({ ...SPARSE, today: onDay(day) })).toBe(due);
  });

  it.each([
    [0, true],
    [3, true],
    [4, false],
    [7, false],
  ])('%i of the last 7 days logged → %s', (loggedDays, due) => {
    expect(statementSuggestionDue({ ...SPARSE, loggedDays })).toBe(due);
  });

  it.each([
    [0, false],
    [29, false],
    [30, true],
  ])('last shown %i days ago → %s', (ago, due) => {
    expect(statementSuggestionDue({ ...SPARSE, lastShown: addDays(SPARSE.today, -ago) })).toBe(due);
  });
});

describe('pickContextCard: statement suggestion (journeys §4 row 7)', () => {
  const NONE: ContextInput = {
    nowMs: Date.UTC(2026, 11, 10, 6, 0),
    latestRead: null,
    readOpened: false,
    checkin: null,
    streak: { current: 3, best: 3, todayLogged: true },
    levelDown: false,
    freezeIntroSeen: true,
  };

  it('shows when due and nothing higher is', () => {
    expect(pickContextCard({ ...NONE, statementDue: true })).toEqual({ kind: 'statement' });
    expect(pickContextCard({ ...NONE, statementDue: false })).toBeNull();
    expect(pickContextCard(NONE)).toBeNull();
  });

  it('sits below every other card, the invite last', () => {
    const due = { ...NONE, statementDue: true };
    expect(pickContextCard({ ...due, inviteDue: true })?.kind).toBe('invite');
    expect(pickContextCard({ ...due, levelDown: true })?.kind).toBe('levelDown');
    expect(pickContextCard({ ...due, checkin: { id: 'c1', completedAt: null } })?.kind).toBe(
      'checkin',
    );
  });
});
