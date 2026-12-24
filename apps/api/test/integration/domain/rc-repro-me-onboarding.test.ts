import { getMe } from '@paisaroll/contracts';
import { describe, expect, it } from 'vitest';
import { expectContract, useHarness } from '../../support/harness';
import { newUser, setUpTracker, takeQuiz, type User } from './helpers';

/**
 * Release-candidate finding R2. Owner of the code: lane S (WS2 platform, `users/user-service.ts`,
 * where both flags are written as false). It fails until they follow the member's own rows.
 */
const h = useHarness();

const onboarding = async (u: User) => {
  const res = await u.as('GET', '/me');
  expectContract(res, getMe, 200);
  return res.body.onboarding;
};

describe('R2: GET /me says how far a member has got (journeys J11 C)', () => {
  it('nothing done, then the quiz, then the tracker', async () => {
    const u = await newUser(h);
    expect(await onboarding(u)).toEqual({ quizCompleted: false, trackerSetUp: false });
    await takeQuiz(u);
    expect.soft(await onboarding(u)).toEqual({ quizCompleted: true, trackerSetUp: false });
    await setUpTracker(u);
    expect.soft(await onboarding(u)).toEqual({ quizCompleted: true, trackerSetUp: true });
  });
});
