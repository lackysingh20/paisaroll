import type { components } from '@/core/api';
import { consentVersion, type AppConfig } from '@/core/config';

type ConsentGrant = components['schemas']['ConsentGrant'];
type ConsentType = components['schemas']['ConsentType'];
export type Locale = components['schemas']['Locale'];

/** Required at sign-up (SH-BRD §4.2; owner, 2026-12-06). */
export const REQUIRED_CONSENTS = [
  'terms_privacy',
  'account_updates',
] as const satisfies readonly ConsentType[];

/** Optional at sign-up, never pre-ticked (consents.md §4.6). */
export const OPTIONAL_CONSENTS = ['marketing'] as const satisfies readonly ConsentType[];

/**
 * What verify answers a new number that sent no consents (400 as built; contract `verifyOtp`).
 * The code stays valid, so the app shows the consent step and verifies again with the same code.
 */
export const SIGN_UP_CONSENT_CODES: readonly string[] = [
  'consents_required',
  'age_confirmation_required',
];

/** PROPOSED: where the full texts live (D17 puts legal pages on paisaroll.com; W-03). */
export const CONSENT_DOCUMENT_URLS = {
  terms: 'https://paisaroll.com/terms',
  privacy: 'https://paisaroll.com/privacy',
} as const;

/**
 * The grants to send with verify, each at the notice version /config publishes
 * (`consent.<type>.version`, consents.md §5) and in the language shown. Null when a version is
 * missing: the app never guesses one.
 */
export function consentGrants(
  choices: { marketing: boolean },
  config: AppConfig | null,
  locale: Locale,
): ConsentGrant[] | null {
  const types: ConsentType[] = [
    ...REQUIRED_CONSENTS,
    ...(choices.marketing ? OPTIONAL_CONSENTS : []),
  ];
  const grants: ConsentGrant[] = [];
  for (const type of types) {
    const documentVersion = consentVersion(config, type);
    if (!documentVersion) return null;
    grants.push({ type, documentVersion, locale });
  }
  return grants;
}
