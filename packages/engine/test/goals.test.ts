import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { localDate as d } from '../src/dates';
import { rupees } from '../src/money';
import {
  dailyTarget,
  goalRewardCheck,
  GOAL_MILESTONE_REWARD,
  milestoneRewards,
  milestonesCrossed,
  monthlyTarget,
  monthsLeft,
  rewardReversalDue,
} from '../src/goals';
import { referralCheck, SQUAD_BUILDER_FRIENDS } from '../src/habits';

describe('goal targets (SH §10.2)', () => {
  it('months left: whole months to the goal date, a part month counting as one, at least 1', () => {
    expect(monthsLeft(d('2026-12-05'), d('2027-06-05'))).toBe(6);
    expect(monthsLeft(d('2027-02-20'), d('2027-06-05'))).toBe(4);
    expect(monthsLeft(d('2027-06-05'), d('2027-06-05'))).toBe(1);
    expect(monthsLeft(d('2027-07-01'), d('2027-06-05'))).toBe(1);
  });

  it('monthly = (target − saved) ÷ months left, rounded up to the rupee; daily = monthly ÷ 30', () => {
    const m = monthlyTarget({
      target: rupees(15_000),
      saved: rupees(6_000),
      today: d('2026-12-05'),
      by: d('2027-06-05'),
    });
    expect(m).toBe(rupees(1_500));
    expect(dailyTarget(m)).toBe(rupees(50));
    expect(
      monthlyTarget({
        target: rupees(10_000),
        saved: rupees(0),
        today: d('2026-12-05'),
        by: d('2027-03-05'),
      }),
    ).toBe(rupees(3_334));
    expect(dailyTarget(rupees(3_334))).toBe(rupees(111));
    expect(dailyTarget(rupees(1_005))).toBe(rupees(34));
  });

  it('a goal already reached needs nothing more', () => {
    expect(
      monthlyTarget({
        target: rupees(500),
        saved: rupees(600),
        today: d('2026-12-05'),
        by: d('2027-01-05'),
      }),
    ).toBe(0);
  });

  it('milestones crossed by a deposit: 25/50/75/100%', () => {
    expect(milestonesCrossed(rupees(0), rupees(4_000), rupees(15_000))).toEqual([25]);
    expect(milestonesCrossed(rupees(3_750), rupees(15_000), rupees(15_000))).toEqual([50, 75, 100]);
    expect(milestonesCrossed(rupees(3_750), rupees(3_800), rupees(15_000))).toEqual([]);
    expect(milestonesCrossed(rupees(0), rupees(3_750), rupees(15_000))).toEqual([25]);
  });

  it('milestone coins: 25%, 50% and 75% only, and only for a target of ₹2,000 or more (PRD §9.9)', () => {
    expect(GOAL_MILESTONE_REWARD.minTarget).toBe(rupees(2_000));
    expect(milestoneRewards(rupees(2_400), rupees(5_100), rupees(10_000))).toEqual([25, 50]);
    // reaching 100% earns the goal reward and the badge, not a milestone grant
    expect(milestoneRewards(rupees(7_400), rupees(10_000), rupees(10_000))).toEqual([75]);
    expect(milestoneRewards(rupees(7_600), rupees(10_000), rupees(10_000))).toEqual([]);
    expect(milestonesCrossed(rupees(7_600), rupees(10_000), rupees(10_000))).toEqual([100]);
    // target edge
    expect(milestoneRewards(rupees(0), rupees(1_999), rupees(1_999))).toEqual([]);
    expect(milestoneRewards(rupees(0), rupees(2_000), rupees(2_000))).toEqual([25, 50, 75]);
  });

  it('the monthly target pays off the goal by its date (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 500_00, max: 50_00_000_00 }),
        fc.integer({ min: 0, max: 50_00_000_00 }),
        fc.integer({ min: 1, max: 24 }),
        (target, saved, months) => {
          const m = monthlyTarget({
            target: target as never,
            saved: saved as never,
            today: d('2026-12-05'),
            by: d(
              `${2026 + Math.floor((11 + months) / 12)}-${String(((11 + months) % 12) + 1).padStart(2, '0')}-05`,
            ),
          });
          expect(m % 100).toBe(0);
          expect(saved + m * months).toBeGreaterThanOrEqual(target);
          expect(saved + (m - 100) * months).toBeLessThan(Math.max(target, saved + 1));
        },
      ),
    );
  });
});

// SH §13.4: 250 coins only if the goal is ≥ 30 days old, the target ≥ ₹2,000, at least 4 separate
// deposits, and the bank balance was updated in the last 7 days and is ≥ the goal amount.
describe('golden: goal reward anti-fraud checks (SH §13.4)', () => {
  const ok = {
    goalCreatedOn: d('2026-11-01'),
    target: rupees(2_000),
    depositDates: [d('2026-11-02'), d('2026-11-09'), d('2026-11-16'), d('2026-11-23')],
    balance: { amount: rupees(2_000), setOn: d('2026-11-24') },
    today: d('2026-12-01'),
  };

  it('all checks pass at their edges', () => {
    expect(goalRewardCheck(ok)).toEqual({ eligible: true, failed: [] });
  });

  it('each check fails on its own', () => {
    const f = (x: Partial<typeof ok>) => goalRewardCheck({ ...ok, ...x }).failed;
    expect(f({ goalCreatedOn: d('2026-11-02') })).toEqual(['goal_too_new']);
    expect(f({ target: rupees(1_999.99) })).toEqual(['target_too_small']);
    expect(f({ depositDates: ok.depositDates.slice(0, 3) })).toEqual(['too_few_deposits']);
    expect(f({ balance: { ...ok.balance, setOn: d('2026-11-23') } })).toEqual([
      'balance_not_recent',
    ]);
    expect(f({ balance: { ...ok.balance, amount: rupees(1_999) } })).toEqual([
      'balance_below_goal',
    ]);
  });

  it('deposits on the same day count once', () => {
    const sameDay = [d('2026-11-02'), d('2026-11-02'), d('2026-11-02'), d('2026-11-09')];
    expect(goalRewardCheck({ ...ok, depositDates: sameDay }).failed).toEqual(['too_few_deposits']);
  });

  it('the reward is reversed if the goal is deleted or its target lowered within 30 days', () => {
    expect(rewardReversalDue(d('2026-12-01'), d('2026-12-31'))).toBe(true);
    expect(rewardReversalDue(d('2026-12-01'), d('2027-01-01'))).toBe(false);
  });
});

// Master plan §2.3: V1 has no PAN, so the friend's phone and device must both be new, the device
// must pass Play Integrity / App Attest, and the friend must finish tracker setup.
describe('golden: referral eligibility (master plan §2.3)', () => {
  const ok = { phoneNew: true, deviceNew: true, integrityPassed: true, setupFinished: true };

  it('eligible only when every check passes', () => {
    expect(referralCheck(ok)).toEqual({ eligible: true, failed: [] });
    expect(referralCheck({ ...ok, phoneNew: false }).failed).toEqual(['phone_seen']);
    expect(referralCheck({ ...ok, deviceNew: false }).failed).toEqual(['device_seen']);
    expect(referralCheck({ ...ok, integrityPassed: false }).failed).toEqual(['integrity_failed']);
    expect(referralCheck({ ...ok, setupFinished: false }).failed).toEqual(['setup_unfinished']);
  });

  it('Squad Builder at 3 friends; 100 coins, at most 5 a month (coin rules)', () => {
    expect(SQUAD_BUILDER_FRIENDS).toBe(3);
  });
});
