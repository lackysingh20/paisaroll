/**
 * Under 18 (PRD §4.10 rule 12; consents §9): WS2's account deletion with the cancellable 30-day
 * wait (CL 62). It runs in its own transaction and revokes the account's sessions.
 */
export { requestDeletion } from '../privacy';
