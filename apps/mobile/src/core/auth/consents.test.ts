import { consentGrants, CONSENT_DOCUMENT_VERSION } from './consents';

describe('consentGrants', () => {
  it('always grants the two required consents', () => {
    expect(consentGrants({ marketing: false })).toEqual([
      { type: 'terms_privacy', documentVersion: CONSENT_DOCUMENT_VERSION },
      { type: 'account_updates', documentVersion: CONSENT_DOCUMENT_VERSION },
    ]);
  });

  it('adds marketing only when ticked', () => {
    expect(consentGrants({ marketing: true }).map((c) => c.type)).toEqual([
      'terms_privacy',
      'account_updates',
      'marketing',
    ]);
  });
});
