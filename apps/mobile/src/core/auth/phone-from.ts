/**
 * How P-Phone was reached (screens.md P-Phone: P-Reveal "Save my plan" · P-Intro/P-Welcome · skip
 * path), as `/phone?from=…`. PROPOSED values: `login` ("I already have an account"), `skip` ("Do it
 * later", D2) and `save` ("Save my plan" on P-Reveal). An unknown or missing value reads as undefined.
 */
export type PhoneFrom = 'login' | 'skip' | 'save';

const VALUES: readonly PhoneFrom[] = ['login', 'skip', 'save'];

export function phoneHref(from: PhoneFrom) {
  return { pathname: '/phone', params: { from } } as const;
}

/** Reads `useLocalSearchParams().from` on P-Phone. */
export function readPhoneFrom(param: string | string[] | undefined): PhoneFrom | undefined {
  return typeof param === 'string' && (VALUES as readonly string[]).includes(param)
    ? (param as PhoneFrom)
    : undefined;
}
