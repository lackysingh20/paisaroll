/**
 * Referral eligibility (master plan §2.3). V1 collects no PAN, so the BRD's "friend's PAN is new"
 * becomes: new phone, new device, a device that passes Play Integrity / App Attest, and tracker
 * setup finished. The 100 coins and the 5-a-month limit are in COIN_RULES.referral.
 */

export const SQUAD_BUILDER_FRIENDS = 3;

export type ReferralFailure =
  'phone_seen' | 'device_seen' | 'integrity_failed' | 'setup_unfinished';

export function referralCheck(friend: {
  phoneNew: boolean;
  deviceNew: boolean;
  integrityPassed: boolean;
  setupFinished: boolean;
}): { eligible: boolean; failed: ReferralFailure[] } {
  const failed: ReferralFailure[] = [];
  if (!friend.phoneNew) failed.push('phone_seen');
  if (!friend.deviceNew) failed.push('device_seen');
  if (!friend.integrityPassed) failed.push('integrity_failed');
  if (!friend.setupFinished) failed.push('setup_unfinished');
  return { eligible: failed.length === 0, failed };
}
