/** Referrals (PRD §9.8; architecture §4.5). Counts only: never a friend's name or number. */
export {
  decideReferral,
  qualifyReferral,
  referralRowsOf,
  referralsForReview,
  referralsOf,
  type ReferralFlag,
  type ReviewItem,
} from './service';
export { registerReferralRoutes } from './routes';
