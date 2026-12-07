import { Redirect, useLocalSearchParams } from 'expo-router';

import { savePendingReferral } from '@/core/auth/referral';

/**
 * Invite links: https://paisaroll.com/r/{CODE} and paisaroll://r/{CODE} (PROPOSED, owner
 * 2026-12-06). Keeps the code for the sign-up step, then opens Home.
 */
export default function ReferralLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  if (code) savePendingReferral(code);
  return <Redirect href="/" />;
}
