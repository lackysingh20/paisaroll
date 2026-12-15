const MOBILE = /^[6-9]\d{9}$/;

/**
 * Accepts what people type or paste ("98765 43210", "09876543210", "+91 98765 43210") and returns
 * E.164 (+91 and 10 digits starting 6–9, SH-BRD §4.2), or null.
 */
export function toIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const local =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return MOBILE.test(local) ? `+91${local}` : null;
}

/**
 * What the number field keeps from typed or pasted text: the 10 local digits, after dropping a
 * pasted +91, 91 or 0. Done before any length cap, so a pasted "+91 98765 43210" isn't cut short.
 */
export function cleanPhoneInput(input: string): string {
  const digits = input.replace(/\D/g, '');
  const local =
    digits.length > 10 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length > 10 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return local.slice(0, 10);
}

/** What the code field keeps from typed or pasted text: the first 6 digits. */
export function cleanCodeInput(input: string): string {
  return input.replace(/\D/g, '').slice(0, 6);
}
