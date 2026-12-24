import { listBadges, pushEntries } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { ev, expense, newUser, push, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * Release-candidate finding R3. Owner of the code: lane H (WS6 api, `streaks/service.ts`).
 * journeys.md J5 steps 1-3: the first entry of the 7th day brings the coins, the badge and the
 * toast. The api pays both when the day closes, after midnight, so this fails. If paying at the
 * close is what is wanted, J5 is what changes and this test goes: see the owner question.
 */
const h = useHarness();
const DAY = 86_400_000;

describe('R3: the 7th day in a row (journeys J5)', () => {
  it('its first entry brings 20 coins and the 7-Day Streak badge', async () => {
    const u = await newUser(h);
    await takeQuiz(u);
    await setUpTracker(u); // +50 coins
    const log = async () => {
      const res = await push(h, u, [ev.create(h, expense(h, rs(10)))]);
      expectContract(res, pushEntries, 200);
      return res.body.authoritative;
    };
    for (let day = 1; day <= 6; day += 1) {
      await log();
      h.clock.advance(DAY);
      await u.renew();
    }
    const seventh = await log();
    expect(seventh.streak.current).toBe(7);
    expect.soft(seventh.coins.balance).toBe(70);
    const badges = await u.as('GET', '/badges');
    expectContract(badges, listBadges, 200);
    const badge = badges.body.badges.find((b: { badge: string }) => b.badge === 'streak_7');
    expect.soft(badge.earnedAt).not.toBeNull();
  });
});
