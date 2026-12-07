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
