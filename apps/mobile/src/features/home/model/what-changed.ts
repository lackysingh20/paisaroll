/**
 * I06 "what changed" (notifications.md I06; journeys.md §2 step 1, AR3): one line at the top of Home
 * on a return visit, e.g. "Since yesterday: 2 spends synced · 6-day streak · +5 coins". Only when
 * something changed; never "Nothing new".
 *
 * PROPOSED: the phone keeps the last visit (account id, IST day, coin balance, streak and the ids of
 * entries still syncing; no amounts) and compares on the next visit. Only good news is named: coins
 * spent or a streak that reset are left out (CLAUDE.md product rule 5).
 */
import { addDays, type LocalDate } from '@paisaroll/engine';
import { createMMKV, type MMKV } from 'react-native-mmkv';

export interface Visit {
  userId: string;
  day: string;
  coins: number | null;
  streak: number | null;
  /** Entries that were still syncing at the end of the visit. */
  pendingIds: string[];
}

export interface Changes {
  since: 'yesterday' | 'lastVisit';
  synced: number;
  streak: number | null;
  coins: number | null;
}

export function whatChanged(
  prev: Visit | null,
  now: { userId: string; coins: number | null; streak: number | null },
  today: LocalDate,
  isSynced: (id: string) => boolean,
): Changes | null {
  if (!prev || prev.userId !== now.userId) return null;
  const synced = prev.pendingIds.filter(isSynced).length;
  const streak =
    now.streak !== null && now.streak > 0 && now.streak > (prev.streak ?? 0) ? now.streak : null;
  const coins =
    now.coins !== null && prev.coins !== null && now.coins > prev.coins
      ? now.coins - prev.coins
      : null;
  if (synced === 0 && streak === null && coins === null) return null;
  return {
    since: prev.day === addDays(today, -1) ? 'yesterday' : 'lastVisit',
    synced,
    streak,
    coins,
  };
}

// The last visit: no personal data or money, so a plain device store (like the intro flag).
const KEY = 'lastVisit';
let storage: MMKV | undefined;
const store = () => (storage ??= createMMKV({ id: 'paisaroll.home' }));

export function loadVisit(): Visit | null {
  const raw = store().getString(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Visit;
  } catch {
    return null;
  }
}

export function saveVisit(visit: Visit): void {
  store().set(KEY, JSON.stringify(visit));
}

/** A session ended: the coins and streak it saw go (`useForgetUser`). */
export function forgetVisit(): void {
  store().remove(KEY);
}

/** Test-only. */
export function clearVisitForTests(): void {
  store().remove(KEY);
}
