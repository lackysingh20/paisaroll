/**
 * P-Setup opens the suggested goal as the last step of onboarding: starting it leads Home, not to
 * the goal (screens.md P-GoalEdit). The link can't say so, as Goals and the level open the same
 * one, so P-Setup leaves word here, in memory: after a restart nobody is onboarding.
 */
let onboarding = false;

export function suggestOnboardingGoal(): void {
  onboarding = true;
}
export const isOnboardingGoal = (): boolean => onboarding;
/** Read by the form it opened; the next form is an ordinary one. */
export function clearOnboardingGoal(): void {
  onboarding = false;
}
