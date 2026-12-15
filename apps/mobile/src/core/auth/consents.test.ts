import type { AppConfig } from '@/core/config';

import { consentGrants } from './consents';

const config = (values: AppConfig['values']): AppConfig => ({
  configVersion: 1,
  flags: { plusEnabled: false, partnerProductsEnabled: false },
  minSupportedAppVersion: { android: '0.0.0', ios: '0.0.0' },
  values,
});

const published = config({
  'consent.terms_privacy.version': '1.0',
  'consent.account_updates.version': '1.1',
  'consent.marketing.version': '2.0',
});

describe('consentGrants', () => {
  it('grants the two required consents at the versions /config publishes, in the shown language', () => {
    expect(consentGrants({ marketing: false }, published, 'en')).toEqual([
      { type: 'terms_privacy', documentVersion: '1.0', locale: 'en' },
      { type: 'account_updates', documentVersion: '1.1', locale: 'en' },
    ]);
  });

  it('adds marketing only when ticked', () => {
    expect(consentGrants({ marketing: true }, published, 'hi')).toEqual([
      { type: 'terms_privacy', documentVersion: '1.0', locale: 'hi' },
      { type: 'account_updates', documentVersion: '1.1', locale: 'hi' },
      { type: 'marketing', documentVersion: '2.0', locale: 'hi' },
    ]);
  });

  it('gives nothing to send when a version is missing, rather than guessing one', () => {
    expect(consentGrants({ marketing: false }, null, 'en')).toBeNull();
    const noMarketing = config({
      'consent.terms_privacy.version': '1.0',
      'consent.account_updates.version': '1.0',
    });
    expect(consentGrants({ marketing: false }, noMarketing, 'en')).toHaveLength(2);
    expect(consentGrants({ marketing: true }, noMarketing, 'en')).toBeNull();
  });
});
