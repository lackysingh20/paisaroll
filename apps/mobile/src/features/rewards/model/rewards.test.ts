import {
  BADGE_ORDER,
  EARN_WAYS,
  coinsNeeded,
  dayMonth,
  freezeBlock,
  isBadgeKey,
  predictedPending,
  sortBadges,
  taskChip,
} from './rewards';

describe('freezeBlock (PRD §9.5 rule 7)', () => {
  it('blocks a third freeze', () => {
    expect(freezeBlock(2, 500)).toEqual({ kind: 'maxHeld', max: 2 });
  });
  it('says how many more coins are needed', () => {
    expect(freezeBlock(0, 30)).toEqual({ kind: 'needMore', more: 20, cost: 50 });
  });
  it('allows a freeze with 50 coins and fewer than 2 held', () => {
    expect(freezeBlock(1, 50)).toBeNull();
  });
});

describe('coinsNeeded', () => {
  it('is never below zero', () => {
    expect(coinsNeeded(100, 30)).toBe(70);
    expect(coinsNeeded(50, 80)).toBe(0);
  });
});

describe('taskChip (PRD §9.2 progress chips)', () => {
  it('earned shows the coins earned', () => {
    expect(
      taskChip({ reason: 'tracker_setup', coins: 50, state: 'earned', progress: null }),
    ).toEqual({ kind: 'earned', count: 50 });
  });
  it('a weekly streak in progress shows the days left', () => {
    expect(
      taskChip({
        reason: 'streak_week',
        coins: 20,
        state: 'in_progress',
        progress: { done: 5, total: 7 },
      }),
    ).toEqual({ kind: 'daysLeft', count: 2 });
  });
  it('other tasks in progress say so in words', () => {
    expect(
      taskChip({
        reason: 'no_spend_day',
        coins: 5,
        state: 'in_progress',
        progress: { done: 3, total: 8 },
      }),
    ).toEqual({ kind: 'inProgress' });
  });
  it('available shows the reward', () => {
    expect(
      taskChip({ reason: 'first_goal', coins: 25, state: 'available', progress: null }),
    ).toEqual({ kind: 'reward', count: 25 });
  });
});

describe('badges (PRD §9.7)', () => {
  it('knows the 6 badge codes', () => {
    expect(BADGE_ORDER).toHaveLength(6);
    expect(isBadgeKey('streak_7')).toBe(true);
    expect(isBadgeKey('top_saver')).toBe(false);
  });
  it('sorts in the PRD order whatever the server order', () => {
    const sorted = sortBadges([
      { badge: 'squad_builder', earnedAt: null },
      { badge: 'goal_achiever', earnedAt: null },
    ]);
    expect(sorted.map((b) => b.badge)).toEqual(['goal_achiever', 'squad_builder']);
  });
});

describe('dayMonth (copy-style §8)', () => {
  it('drops the year in the current year', () => {
    expect(dayMonth('2026-12-31', '2026-12-10')).toEqual({ day: 31, month: 12, year: null });
  });
  it('keeps the year otherwise, and reads timestamps in IST', () => {
    expect(dayMonth('2027-01-05', '2026-12-10')).toEqual({ day: 5, month: 1, year: 2027 });
    expect(dayMonth('2026-11-11T20:00:00Z', '2026-12-10')).toEqual({
      day: 12,
      month: 11,
      year: null,
    });
  });
});

describe('EARN_WAYS (PRD §9.9)', () => {
  it('lists every earn rule with its coins from the engine', () => {
    expect(EARN_WAYS).toContainEqual({ reason: 'goal_achieved', coins: 250 });
    expect(EARN_WAYS).toHaveLength(10);
  });
});

describe('predictedPending (offline-sync §10 "+N pending")', () => {
  const live = {
    reason: 'no_spend_day' as const,
    coins: 5,
    state: 'available' as const,
    progress: { done: 2, total: 8 },
  };
  it('today marked "No spend today" and not yet paid: 5', () => {
    expect(predictedPending({ tasks: [live], noSpendToday: true, spentToday: false })).toBe(5);
  });
  it('nothing when not marked, already paid, a spend logged today, or the month is used up', () => {
    expect(predictedPending({ tasks: [live], noSpendToday: false, spentToday: false })).toBe(0);
    expect(
      predictedPending({
        tasks: [{ ...live, state: 'earned' }],
        noSpendToday: true,
        spentToday: false,
      }),
    ).toBe(0);
    expect(predictedPending({ tasks: [live], noSpendToday: true, spentToday: true })).toBe(0);
    // The server leaves the task out once 8 days this month stand.
    expect(predictedPending({ tasks: [], noSpendToday: true, spentToday: false })).toBe(0);
  });
  it('keeps to the 200-a-day habit cap with the habit coins already paid today', () => {
    const tasks = [
      live,
      { reason: 'streak_week' as const, coins: 197, state: 'earned' as const, progress: null },
    ];
    expect(predictedPending({ tasks, noSpendToday: true, spentToday: false })).toBe(3);
  });
});
