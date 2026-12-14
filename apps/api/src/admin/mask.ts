import { maskPhone } from '../core/crypto';

/** Masked by default (PRD §13.1). The plain values only leave through the audited reveal. */

/** A deleted account's number is a random pseudonym (retention §7.3), so no digits are shown. */
export function maskedPhoneFor(status: string, decrypt: () => string): string {
  return status === 'deleted' ? '+91 ••••• •••' : maskPhone(decrypt());
}

/** "Asha Rao" → "AR"; "asha" → "A". At most two letters. */
export function nameInitials(name: string | null): string | null {
  if (!name) return null;
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]!.toLocaleUpperCase('en-IN'));
  return letters.length > 0 ? letters.join('') : null;
}

/** "asha.rao@gmail.com" → "a•••@g•••.com". PROPOSED format: first letter of each part, the TLD. */
export function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  if (at < 1) return '•••';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${[...local][0]}•••@${domain ? `${[...domain][0]}•••` : '•••'}${tld}`;
}
