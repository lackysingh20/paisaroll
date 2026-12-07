import { describe, expect, it } from 'vitest';
import {
  createKeyHasher,
  createOtpHasher,
  createPhoneCipher,
  createPhoneHasher,
  generateOtp,
  generateReferralCode,
  generateRefreshToken,
  hashRefreshToken,
  maskPhone,
  normaliseReferralCode,
  REFERRAL_ALPHABET,
} from '../../src/core/crypto';

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);
const PHONE = '+919876543210';

describe('phone cipher (AES-256-GCM)', () => {
  it('round-trips and never stores the number in plain text', () => {
    const cipher = createPhoneCipher(KEY_A);
    const blob = cipher.encrypt(PHONE);
    expect(blob.includes(Buffer.from(PHONE))).toBe(false);
    expect(blob.includes(Buffer.from('9876543210'))).toBe(false);
    expect(cipher.decrypt(blob)).toBe(PHONE);
  });

  it('uses a fresh nonce for every value', () => {
    const cipher = createPhoneCipher(KEY_A);
    expect(cipher.encrypt(PHONE).equals(cipher.encrypt(PHONE))).toBe(false);
  });

  it('lays out version, key id, nonce, ciphertext and tag', () => {
    const blob = createPhoneCipher(KEY_A).encrypt(PHONE);
    expect(blob[0]).toBe(0x01);
    expect(blob.length).toBe(1 + 4 + 12 + PHONE.length + 16);
  });

  it('decrypts values written under a previous key after rotation', () => {
    const old = createPhoneCipher(KEY_A).encrypt(PHONE);
    const rotated = createPhoneCipher(KEY_B, [KEY_A]);
    expect(rotated.decrypt(old)).toBe(PHONE);
    expect(rotated.encrypt(PHONE).subarray(1, 5).equals(old.subarray(1, 5))).toBe(false);
  });

  it('refuses a value whose key is unknown', () => {
    const old = createPhoneCipher(KEY_A).encrypt(PHONE);
    expect(() => createPhoneCipher(KEY_B).decrypt(old)).toThrow(/no key/);
  });

  it('detects tampering, including with the header', () => {
    const cipher = createPhoneCipher(KEY_A);
    const body = cipher.encrypt(PHONE);
    body[body.length - 20]! ^= 0x01;
    expect(() => cipher.decrypt(body)).toThrow();
    const header = cipher.encrypt(PHONE);
    header[0] = 0x02;
    expect(() => cipher.decrypt(header)).toThrow(/format/);
  });
});

describe('phone HMAC', () => {
  it('is deterministic per key and differs across keys', () => {
    const a = createPhoneHasher(KEY_A);
    expect(a(PHONE).equals(a(PHONE))).toBe(true);
    expect(a(PHONE)).toHaveLength(32);
    expect(createPhoneHasher(KEY_B)(PHONE).equals(a(PHONE))).toBe(false);
    expect(a('+919876543211').equals(a(PHONE))).toBe(false);
  });

  it('uses a key separate from the rate-limit key', () => {
    const phone = createPhoneHasher(KEY_A)(PHONE).subarray(0, 16).toString('base64url');
    expect(createKeyHasher(KEY_A)(PHONE)).not.toBe(phone);
  });
});

describe('maskPhone', () => {
  it('shows only the last three digits', () => {
    expect(maskPhone(PHONE)).toBe('+91 ••••• ••210');
  });
});

describe('OTP', () => {
  it('is always 6 digits, zero-padded', () => {
    const codes = Array.from({ length: 2000 }, generateOtp);
    expect(codes.every((c) => /^\d{6}$/.test(c))).toBe(true);
    expect(new Set(codes).size).toBeGreaterThan(1990);
    expect(codes.some((c) => c.startsWith('0'))).toBe(true);
  });

  it('is stored as a keyed hash bound to its request', () => {
    const hasher = createOtpHasher(KEY_A);
    const stored = hasher.hash('req-1', '123456');
    expect(stored.includes(Buffer.from('123456'))).toBe(false);
    expect(hasher.matches('req-1', '123456', stored)).toBe(true);
    expect(hasher.matches('req-1', '123457', stored)).toBe(false);
    expect(hasher.matches('req-2', '123456', stored)).toBe(false);
    expect(createOtpHasher(KEY_B).matches('req-1', '123456', stored)).toBe(false);
  });

  it('rejects a stored hash of the wrong length without throwing', () => {
    expect(createOtpHasher(KEY_A).matches('req-1', '123456', Buffer.alloc(3))).toBe(false);
  });
});

describe('refresh tokens', () => {
  it('are 32 random bytes in base64url, stored as SHA-256', () => {
    const token = generateRefreshToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(generateRefreshToken()).not.toBe(token);
    expect(hashRefreshToken(token)).toHaveLength(32);
    expect(hashRefreshToken(token).equals(hashRefreshToken(token))).toBe(true);
  });
});

describe('referral codes', () => {
  it('are 8 characters with no lookalikes', () => {
    expect(REFERRAL_ALPHABET).toHaveLength(32);
    expect(REFERRAL_ALPHABET).not.toMatch(/[01IO]/);
    for (let i = 0; i < 500; i++) {
      expect(generateReferralCode()).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    }
  });

  it('are entered case-insensitively and rejected when malformed', () => {
    expect(normaliseReferralCode(' 7kq3mzp9 ')).toBe('7KQ3MZP9');
    expect(normaliseReferralCode('7KQ3MZP')).toBeNull();
    expect(normaliseReferralCode('7KQ3MZP90')).toBeNull();
    expect(normaliseReferralCode('OKQ3MZP9')).toBeNull();
    expect(normaliseReferralCode('1KQ3MZP9')).toBeNull();
  });
});
