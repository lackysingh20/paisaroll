/**
 * One-time Home prompts after setup (consents.md §3 stages 4–5; plan §4 stage 5): the analytics card
 * (PRD §5.6), the guided first spend (§6.4) and the reminders pre-prompt (§6.5). Setup makes the
 * first two due; each is done once answered. Kept per account on this phone: flags only, no
 * personal data, so a plain device store (like the intro flag).
 */
import { createMMKV, type MMKV } from 'react-native-mmkv';

import type { components } from '@/core/api';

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

/** The account's one-time moments (contract `Moment`). */
export type Moment = components['schemas']['Moment'];

/** The server's one-time moment for the pre-prompt now due: the re-offer has its own. */
export function remindersMoment(userId: string): 'reminders_prompt' | 'reminders_prompt_retry' {
  return store().getString(`prompt.notifPrimeAgain.${userId}`) === 'done'
    ? 'reminders_prompt_retry'
    : 'reminders_prompt';
}

/** Journeys §4 "until opened": the monthly read's Home card, per cycle. */
export function readOpened(userId: string, cycleStart: string): boolean {
  return store().getString(`seen.monthlyRead.${userId}`) === cycleStart;
}
export function markReadOpened(userId: string, cycleStart: string): void {
  store().set(`seen.monthlyRead.${userId}`, cycleStart);
}

/** Journeys §4 row 6 "seen once": the invite card was shown (PROPOSED: per phone, not per account). */
export function inviteCardSeen(userId: string): boolean {
  return store().getBoolean(`seen.inviteCard.${userId}`) === true;
}
export function markInviteCardSeen(userId: string): void {
  store().set(`seen.inviteCard.${userId}`, true);
}

/** I05 "at most once per 30 days": the IST day the card was last shown (PROPOSED: per phone). */
export function statementSuggestionShown(userId: string): string | undefined {
  return store().getString(`seen.statementSuggestion.${userId}`);
}
export function markStatementSuggestionShown(userId: string, day: string): void {
  store().set(`seen.statementSuggestion.${userId}`, day);
}

/** I08 "once": the assessment whose level-down card was shown. */
export function levelDownSeen(userId: string): string | undefined {
  return store().getString(`seen.levelDown.${userId}`);
}
export function markLevelDownSeen(userId: string, assessmentId: string): void {
  store().set(`seen.levelDown.${userId}`, assessmentId);
}

/** WS7 M3 item 12 "once per change": the last assessment whose level-up moment was shown. */
export function levelUpSeen(userId: string): string | undefined {
  return store().getString(`seen.levelUp.${userId}`);
}
export function markLevelUpSeen(userId: string, assessmentId: string): void {
  store().set(`seen.levelUp.${userId}`, assessmentId);
  store().set(`seen.levelUp.${userId}.${assessmentId}`, true);
}
/** Whether this assessment's level-up moment was shown, whichever others were shown since. */
export function levelUpShown(userId: string, assessmentId: string): boolean {
  return (
    store().getBoolean(`seen.levelUp.${userId}.${assessmentId}`) === true ||
    levelUpSeen(userId) === assessmentId // shown before each assessment had its own record
  );
}

/** P-MoneyTypeReveal "shown once" (PRD §8.7; conflict-log 107 C4): seen on this phone, per user. */
export function moneyTypeRevealSeen(userId: string): boolean {
  return store().getBoolean(`seen.moneyTypeReveal.${userId}`) === true;
}
export function markMoneyTypeRevealSeen(userId: string): void {
  store().set(`seen.moneyTypeReveal.${userId}`, true);
}
