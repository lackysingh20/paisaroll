/**
 * Which P-Welcome banner to show (PRD §4.2; journeys J11 B, D; J13). `reason` is
 * `useSession().signedOutReason`: `user` (signed out on this phone), `account_deleted`, or the
 * server's error code when the server ended the session (auth-sessions §10).
 *
 * PROPOSED: the server's `reason` detail on `session_revoked` doesn't reach the app, so every
 * `session_revoked` reads as another phone; every other server code reads as "logged out".
 */
export type WelcomeBanner = 'deleted' | 'elsewhere' | 'loggedOut';

export function welcomeBanner(
  reason: string | null,
  deletionScheduledFor: string | null,
): WelcomeBanner | null {
  if (reason === null || reason === 'user') return null;
  if (reason === 'account_deleted') return deletionScheduledFor ? 'deleted' : null;
  if (reason === 'session_revoked') return 'elsewhere';
  return 'loggedOut';
}
