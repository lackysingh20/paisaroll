import { localDate, paise } from '@paisaroll/engine';

import {
  addMonths,
  canAddCustomGoal,
  coinsMayBeTakenBack,
  goalPlan,
  nameError,
  progressPercent,
  splitGoals,
  targetError,
  withdrawalError,
  type Goal,
} from './goals';

const base: Goal = {
  id: 'g',
  kind: 'custom',
  tile: 'trip',
  name: 'Trip',
  targetPaise: 1_500_000,
  savedPaise: 600_000,
  openingPaise: 0,
  targetDate: '2027-06-10',
  etaMonths: null,
  monthlyTargetPaise: 150_000,
  dailyTargetPaise: 5_000,
  milestonesReached: [25],
  status: 'active',
  createdAt: '2026-11-01T10:00:00+05:30',
  achievedAt: null,
};

describe('goal maths for the screens (PRD §7.4)', () => {
  it('AC1: ₹15,000 target, ₹6,000 saved, 6 months left → ₹1,500 a month, about ₹50 a day', () => {
    const today = localDate('2026-12-10');
    expect(
      goalPlan({
        target: paise(1_500_000),
        saved: paise(600_000),
        today,
        by: addMonths(today, 6),
      }),
    ).toEqual({ monthly: 150_000, daily: 5_000 });
  });

  it('adds months and keeps the day inside short months', () => {
    expect(addMonths(localDate('2026-12-10'), 3)).toBe('2027-03-10');
    expect(addMonths(localDate('2026-08-31'), 6)).toBe('2027-02-28');
  });

  it('progress is a whole percent that stops at 100', () => {
    expect(progressPercent(600_000, 1_500_000)).toBe(40);
    expect(progressPercent(1_499_999, 1_500_000)).toBe(99);
    expect(progressPercent(2_000_000, 1_500_000)).toBe(100);
  });

  it('target ₹500–₹50,00,000 and a name of 2–30 characters (PRD §7.4)', () => {
    expect(targetError(null)).toBe('required');
    expect(targetError(49_900)).toBe('tooSmall');
    expect(targetError(50_000)).toBeNull();
    expect(targetError(500_000_100)).toBe('tooLarge');
    expect(nameError(' ')).toBe('required');
    expect(nameError('A')).toBe('tooShort');
    expect(nameError('Goa')).toBeNull();
    expect(nameError('x'.repeat(31))).toBe('tooLong');
  });

  it('a withdrawal is ₹1 up to the saved amount (PRD §7.5)', () => {
    expect(withdrawalError(null, 600_000)).toBe('required');
    expect(withdrawalError(600_100, 600_000)).toBe('tooLarge');
    expect(withdrawalError(600_000, 600_000)).toBeNull();
  });

  it('splits the emergency fund, active and achieved goals; the limit counts active custom goals', () => {
    const ef: Goal = { ...base, id: 'ef', kind: 'emergency', tile: 'emergency_fund' };
    const done: Goal = { ...base, id: 'done', status: 'achieved' };
    const split = splitGoals([base, ef, done]);
    expect(split.emergency?.id).toBe('ef');
    expect(split.active.map((g) => g.id)).toEqual(['g']);
    expect(split.achieved.map((g) => g.id)).toEqual(['done']);

    const five = Array.from({ length: 5 }, (_, i) => ({ ...base, id: `g${i}` }));
    expect(canAddCustomGoal([...five, ef])).toBe(false);
    expect(canAddCustomGoal([...five.slice(1), done, ef])).toBe(true);
  });

  it('warns about coins only when the goal could have earned them (₹2,000+ and a milestone)', () => {
    expect(coinsMayBeTakenBack(base)).toBe(true);
    expect(coinsMayBeTakenBack({ ...base, milestonesReached: [] })).toBe(false);
    expect(coinsMayBeTakenBack({ ...base, targetPaise: 150_000 })).toBe(false);
  });
});
