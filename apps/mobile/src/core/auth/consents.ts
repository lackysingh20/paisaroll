import type { components } from '@/core/api';

type ConsentGrant = components['schemas']['ConsentGrant'];
type ConsentType = components['schemas']['ConsentType'];

/** Required at sign-up (SH-BRD §4.2; owner, 2026-12-06). */
export const REQUIRED_CONSENTS = [
  'terms_privacy',
  'account_updates',
] as const satisfies readonly ConsentType[];

/** Optional at sign-up, never pre-ticked. */
export const OPTIONAL_CONSENTS = ['marketing'] as const satisfies readonly ConsentType[];

/**
 * PROPOSED: version of the consent texts. Moves to GET /config (WS-3 contract-change request 5).
 */
export const CONSENT_DOCUMENT_VERSION = '2026-12-01';

/**
 * PROPOSED: the error code verify returns for a new user who sent no consents (WS-3 contract-change
 * request 4). The app then shows the consent step and verifies again with the same code.
 */
export const CONSENTS_REQUIRED_CODE = 'consents_required';

/** PROPOSED: where the full texts live (D17 puts legal pages on paisaroll.com). */
export const CONSENT_DOCUMENT_URLS = {
  terms: 'https://paisaroll.com/terms',
  privacy: 'https://paisaroll.com/privacy',
} as const;

export function consentGrants(choices: { marketing: boolean }): ConsentGrant[] {
  const types: ConsentType[] = [
    ...REQUIRED_CONSENTS,
    ...(choices.marketing ? OPTIONAL_CONSENTS : []),
  ];
  return types.map((type) => ({ type, documentVersion: CONSENT_DOCUMENT_VERSION }));
}
