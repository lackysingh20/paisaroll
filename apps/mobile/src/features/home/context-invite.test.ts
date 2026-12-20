import { pickContextCard, type ContextInput } from './model/context-card';

const NOW = Date.UTC(2026, 11, 10, 6, 0);
const NONE: ContextInput = {
  nowMs: NOW,
  latestRead: null,
  readOpened: false,
  checkin: null,
  streak: { current: 3, best: 3, todayLogged: true },
  levelDown: false,
  freezeIntroSeen: true,
};

// journeys §4 row 6 (PROPOSED trigger: the I09 sheet's `invite_prompt` moment is seen).
describe('pickContextCard: invite friends', () => {
  it('shows when due and nothing higher is', () => {
    expect(pickContextCard({ ...NONE, inviteDue: true })).toEqual({ kind: 'invite' });
    expect(pickContextCard({ ...NONE, inviteDue: false })).toBeNull();
    expect(pickContextCard(NONE)).toBeNull();
  });

  it('sits below the freeze intro', () => {
    const both = {
      ...NONE,
      streak: { current: 7, best: 7, todayLogged: true },
      freezeIntroSeen: false,
      inviteDue: true,
    };
    expect(pickContextCard(both)?.kind).toBe('freezeIntro');
    expect(pickContextCard({ ...both, freezeIntroSeen: true })?.kind).toBe('invite');
    expect(pickContextCard({ ...both, levelDown: true })?.kind).toBe('levelDown');
  });
});
