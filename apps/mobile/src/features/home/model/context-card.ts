/**
 * Home's contextual card slot (PRD §6.2 row 8; journeys.md §4, order Proposed there): one card at a
 * time, the highest that's due; nothing due → today's micro-insight shows instead.
 *
 * PROPOSED (6, invite): due once the account's `invite_prompt` moment is seen (the I09 sheet was
 * shown and dismissed), until the card has been shown once on this phone.
 */
const WEEK_MS = 7 * 86_400_000;
/** I04: plan §4 stage 7, a 7-day streak. */
const FREEZE_INTRO_STREAK = 7;

export type ContextCard =
  | { kind: 'monthlyRead'; cycleStart: string }
  | { kind: 'checkin'; id: string }
  | { kind: 'freshStart' }
  | { kind: 'levelDown' }
  | { kind: 'freezeIntro' }
  | { kind: 'invite' }
  | { kind: 'statement' };

export interface ContextInput {
  nowMs: number;
  /** The newest monthly read. */
  latestRead: { cycleStart: string; createdAt: string } | null;
  /** Its card was opened on this phone. */
  readOpened: boolean;
  checkin: { id: string; completedAt: string | null } | null;
  streak: { current: number; best: number; todayLogged: boolean } | null;
  /** The latest assessment lowered the identity and its I08 card hasn't been seen. */
  levelDown: boolean;
  /** The account's `freeze_intro` moment; null while unknown. */
  freezeIntroSeen: boolean | null;
  /** After a peak the I09 sheet was dismissed, and this card hasn't been shown yet. */
  inviteDue?: boolean;
  /** I05: sparse logging in the tracker's weeks 2–3 (`statement-suggestion.ts`). */
  statementDue?: boolean;
}

export function pickContextCard(x: ContextInput): ContextCard | null {
  const read = x.latestRead;
  if (read && !x.readOpened && x.nowMs - Date.parse(read.createdAt) <= WEEK_MS)
    return { kind: 'monthlyRead', cycleStart: read.cycleStart };
  if (x.checkin && x.checkin.completedAt === null) return { kind: 'checkin', id: x.checkin.id };
  const s = x.streak;
  if (s && s.current === 0 && s.best > 0 && !s.todayLogged) return { kind: 'freshStart' };
  if (x.levelDown) return { kind: 'levelDown' };
  if (s && s.current >= FREEZE_INTRO_STREAK && x.freezeIntroSeen === false)
    return { kind: 'freezeIntro' };
  if (x.inviteDue) return { kind: 'invite' };
  if (x.statementDue) return { kind: 'statement' };
  return null;
}
