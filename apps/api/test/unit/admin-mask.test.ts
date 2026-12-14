import { describe, expect, it } from 'vitest';
import { maskedPhoneFor, maskEmail, nameInitials } from '../../src/admin/mask';

describe('admin masking (PRD §13.1)', () => {
  it('shows only the last three digits of a phone number', () => {
    expect(maskedPhoneFor('active', () => '+919876543210')).toBe('+91 ••••• ••210');
  });

  it("never decrypts or shows a deleted account's pseudonym", () => {
    const decrypt = () => {
      throw new Error('must not decrypt');
    };
    expect(maskedPhoneFor('deleted', decrypt)).toBe('+91 ••••• •••');
  });

  it('reduces a name to at most two initials', () => {
    expect(nameInitials('Asha Rao')).toBe('AR');
    expect(nameInitials('  asha   rao  kumar ')).toBe('AR');
    expect(nameInitials('Asha')).toBe('A');
    expect(nameInitials('आशा राव')).toBe('आर');
    expect(nameInitials('')).toBeNull();
    expect(nameInitials('   ')).toBeNull();
    expect(nameInitials(null)).toBeNull();
  });

  it('keeps one letter of each part of an email, and the TLD', () => {
    expect(maskEmail('asha.rao@gmail.com')).toBe('a•••@g•••.com');
    expect(maskEmail('a@b.co.in')).toBe('a•••@b•••.in');
    expect(maskEmail('x@localhost')).toBe('x•••@l•••');
    expect(maskEmail('broken')).toBe('•••');
    expect(maskEmail(null)).toBeNull();
  });
});
