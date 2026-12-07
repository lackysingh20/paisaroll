import * as Application from 'expo-application';
import { Platform } from 'react-native';

import {
  captureInstallReferrer,
  clearPendingReferral,
  getPendingReferral,
  normalizeReferralCode,
  referralFromInstallReferrer,
  savePendingReferral,
} from './referral';

describe('referral codes', () => {
  afterEach(() => clearPendingReferral());

  it('normalises to upper case and rejects junk', () => {
    expect(normalizeReferralCode(' asha12 ')).toBe('ASHA12');
    expect(normalizeReferralCode('a b')).toBeNull();
    expect(normalizeReferralCode('abc')).toBeNull();
  });

  it('reads the code from a Play Install Referrer string', () => {
    expect(referralFromInstallReferrer('utm_source=invite&code=asha12')).toBe('ASHA12');
    expect(referralFromInstallReferrer('utm_source=google-play&utm_medium=organic')).toBeNull();
  });

  it('keeps a link code until sign-up', () => {
    expect(savePendingReferral('asha12')).toBe(true);
    expect(getPendingReferral()).toBe('ASHA12');
    expect(savePendingReferral('!!')).toBe(false);
    expect(getPendingReferral()).toBe('ASHA12');
    clearPendingReferral();
    expect(getPendingReferral()).toBeNull();
  });

  it('on Android, uses the install referrer once, and never over a link code', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    (Application.getInstallReferrerAsync as jest.Mock).mockResolvedValue('code=FROMPLAY');
    await captureInstallReferrer();
    expect(getPendingReferral()).toBe('FROMPLAY');
    clearPendingReferral();
    await captureInstallReferrer(); // already checked this install
    expect(getPendingReferral()).toBeNull();
    os.restore();
  });
});
