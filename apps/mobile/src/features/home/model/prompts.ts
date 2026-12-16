/**
 * One-time Home prompts after setup (consents.md §3 stages 4–5; plan §4 stage 5): the analytics card
 * (PRD §5.6), the guided first spend (§6.4) and the reminders pre-prompt (§6.5). Setup makes the
 * first two due; each is done once answered. Kept per account on this phone: flags only, no
 * personal data, so a plain device store (like the intro flag).
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

export type HomePrompt = 'analyticsCard' | 'firstSpend' | 'notifPrime';
type State = 'due' | 'done';

let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.home' }));
const key = (userId: string, prompt: HomePrompt) => `prompt.${prompt}.${userId}`;

export function promptDue(userId: string, prompt: HomePrompt): boolean {
  return store().getString(key(userId, prompt)) === 'due';
}

/** Makes a prompt due, unless it was already answered. */
export function markPromptDue(userId: string, prompt: HomePrompt): void {
  if (store().getString(key(userId, prompt)) !== 'done') set(userId, prompt, 'due');
}

export function markPromptDone(userId: string, prompt: HomePrompt): void {
  set(userId, prompt, 'done');
}

function set(userId: string, prompt: HomePrompt, state: State) {
  store().set(key(userId, prompt), state);
}

/**
 * P-NotifPrime "Not now" (PRD §6.5; journeys AR8): it may be offered once more after the first
 * weekly check-in (PROPOSED there), then never. Call this when that check-in finishes.
 */
export function offerRemindersAgain(userId: string): void {
  const again = `prompt.notifPrimeAgain.${userId}`;
  if (store().getString(again) !== 'due') return;
  store().set(again, 'done');
  set(userId, 'notifPrime', 'due');
}

export function declineReminders(userId: string): void {
  const again = `prompt.notifPrimeAgain.${userId}`;
  if (store().getString(again) === undefined) store().set(again, 'due');
  set(userId, 'notifPrime', 'done');
}

export type Moment = 'analytics_card' | 'reminders_prompt' | 'reminders_prompt_retry';

/** The server's one-time moment for the pre-prompt now due: the re-offer has its own. */
export function remindersMoment(userId: string): Moment {
  return store().getString(`prompt.notifPrimeAgain.${userId}`) === 'done'
    ? 'reminders_prompt_retry'
    : 'reminders_prompt';
}
