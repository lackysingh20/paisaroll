import type { AppDeps } from '../../core/deps';

/**
 * RELEASE BLOCKER: WS2 wires this to its privacy module's account deletion (the cancellable 30-day
 * wait, CL 62) before any release (owner ruling 2026-12-10 on WS6 Q4). Until then it only records
 * that a deletion is due; nothing is deleted.
 *
 * Called when an account says it is under 18 (PRD §4.10 rule 12; consents §9).
 */
export async function requestDeletion(
  deps: AppDeps,
  userId: string,
  reason: 'under_18',
): Promise<void> {
  deps.logger.warn({ code: 'deletion_requested', reason, user_id: userId }, 'deletion requested');
}
