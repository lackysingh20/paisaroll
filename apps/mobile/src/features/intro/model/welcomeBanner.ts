/**
 * Which P-Welcome banner to show (PRD §4.2; journeys J11 B, D, E; J13). `reason` is
 * `useSession().signedOutReason`: `user` (signed out on this phone), `account_deleted`, or the
 * server's error code when the server ended the session (auth-sessions §10). `detail` is
 * `signedOutDetail`, the server's `reason` with that code.
 *
 * "Another phone" only when `endedOnAnotherPhone()` says so (`session_revoked` with
 * `signed_in_elsewhere`). Every other server-ended session, `refresh_reused` included, reads as
 * "logged out" (journeys J11 E, conflict-log 84).
 */
import { endedOnAnotherPhone } from '@/core/session/SessionProvider';

export type WelcomeBanner = 'deleted' | 'elsewhere' | 'loggedOut';

export function welcomeBanner(
  reason: string | null,
  deletionScheduledFor: string | null,
  detail: string | null = null,
): WelcomeBanner | null {
  if (reason === null || reason === 'user') return null;
  if (reason === 'account_deleted') return deletionScheduledFor ? 'deleted' : null;
  if (endedOnAnotherPhone({ signedOutReason: reason, signedOutDetail: detail })) return 'elsewhere';
  return 'loggedOut';
}
