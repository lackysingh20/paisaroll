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
