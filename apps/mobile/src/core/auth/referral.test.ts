import * as Application from 'expo-application';
import { Platform } from 'react-native';

import {
  captureInstallReferrer,
  cleanReferralInput,
  clearPendingReferral,
  getPendingReferral,
  normalizeReferralCode,
  referralFromInstallReferrer,
  savePendingReferral,
} from './referral';

describe('referral codes', () => {
  afterEach(() => clearPendingReferral());

  it('accepts 8 characters from the ADR 0200 alphabet, in any case', () => {
    expect(normalizeReferralCode(' asha2345 ')).toBe('ASHA2345');
    expect(normalizeReferralCode('XYZW6789')).toBe('XYZW6789');
  });

  it('rejects the wrong length and the look-alikes 0, O, 1 and I', () => {
    expect(normalizeReferralCode('ASHA234')).toBeNull();
    expect(normalizeReferralCode('ASHA23456')).toBeNull();
    expect(normalizeReferralCode('ASH 2345')).toBeNull();
    for (const lookAlike of ['0', 'O', '1', 'I']) {
      expect(normalizeReferralCode(`ASHA234${lookAlike}`)).toBeNull();
    }
  });

  it('cleans what is typed or pasted into the field: trim, upper case, at most 8', () => {
    expect(cleanReferralInput('  asha2345  ')).toBe('ASHA2345');
    expect(cleanReferralInput('asha2345xyz')).toBe('ASHA2345');
    expect(cleanReferralInput('as')).toBe('AS');
    // A wrong character stays visible, so the field can say the code won't work.
    expect(cleanReferralInput('asho')).toBe('ASHO');
  });

  it('reads the code from a Play Install Referrer string', () => {
    expect(referralFromInstallReferrer('utm_source=invite&code=asha2345')).toBe('ASHA2345');
    expect(referralFromInstallReferrer('utm_source=google-play&utm_medium=organic')).toBeNull();
  });

  it('keeps a link code until sign-up', () => {
    expect(savePendingReferral('asha2345')).toBe(true);
    expect(getPendingReferral()).toBe('ASHA2345');
    expect(savePendingReferral('!!')).toBe(false);
    expect(getPendingReferral()).toBe('ASHA2345');
    clearPendingReferral();
    expect(getPendingReferral()).toBeNull();
  });

  it('on Android, uses the install referrer once, and never over a link code', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    (Application.getInstallReferrerAsync as jest.Mock).mockResolvedValue('code=PLAY2345');
    await captureInstallReferrer();
    expect(getPendingReferral()).toBe('PLAY2345');
    clearPendingReferral();
    await captureInstallReferrer(); // already checked this install
    expect(getPendingReferral()).toBeNull();
    os.restore();
  });
});
