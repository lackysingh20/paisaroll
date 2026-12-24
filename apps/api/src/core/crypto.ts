import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';

/**
 * Crypto helpers (master plan §8; ADR 0200). Each secret from Secret Manager is a random string;
 * HKDF-SHA256 derives a separate 32-byte key per purpose from it. The labels are part of the
 * stored data's format: changing one means re-keying every row.
 */
export function deriveKey(secret: string, label: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), `paisaroll/${label}/v1`, 32));
}

function hmac(key: Buffer, data: string | Buffer): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** 4-byte key id: the first bytes of HMAC(key, "key-id"). Identifies a key without revealing it. */
function keyId(key: Buffer): Buffer {
  return hmac(key, 'key-id').subarray(0, 4);
}

// ---------------------------------------------------------------------------------------------
// Phone numbers: AES-256-GCM for display and sending, HMAC-SHA256 for lookups.

const PHONE_FORMAT_V1 = 0x01;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 1 + 4;

export interface PhoneCipher {
  encrypt(phone: string): Buffer;
  decrypt(blob: Buffer): string;
  /** The first bytes of every value written with the current key: format version and key id. */
  currentHeader: Buffer;
}

/**
 * `phone_enc` layout: version (1 byte) ‖ key id (4) ‖ nonce (12) ‖ ciphertext ‖ tag (16).
 * The header is authenticated as associated data. `previous` keys decrypt only, for rotation.
 */
export function createPhoneCipher(current: string, previous: readonly string[] = []): PhoneCipher {
  const encKey = deriveKey(current, 'phone-enc');
  const ring = new Map<string, Buffer>();
  for (const secret of [current, ...previous]) {
    const k = deriveKey(secret, 'phone-enc');
    ring.set(keyId(k).toString('hex'), k);
  }
  const currentHeader = Buffer.concat([Buffer.from([PHONE_FORMAT_V1]), keyId(encKey)]);

  return {
    currentHeader,
    encrypt(phone) {
      const header = currentHeader;
      const nonce = randomBytes(NONCE_BYTES);
      const cipher = createCipheriv('aes-256-gcm', encKey, nonce, { authTagLength: TAG_BYTES });
      cipher.setAAD(header);
      const ct = Buffer.concat([cipher.update(phone, 'utf8'), cipher.final()]);
      return Buffer.concat([header, nonce, ct, cipher.getAuthTag()]);
    },
    decrypt(blob) {
      if (blob.length < HEADER_BYTES + NONCE_BYTES + TAG_BYTES || blob[0] !== PHONE_FORMAT_V1) {
        throw new Error('phone_enc: unknown format');
      }
      const header = blob.subarray(0, HEADER_BYTES);
      const key = ring.get(header.subarray(1).toString('hex'));
      if (!key) throw new Error('phone_enc: no key for this key id');
      const nonce = blob.subarray(HEADER_BYTES, HEADER_BYTES + NONCE_BYTES);
      const tag = blob.subarray(blob.length - TAG_BYTES);
      const ct = blob.subarray(HEADER_BYTES + NONCE_BYTES, blob.length - TAG_BYTES);
      // A fixed tag length: GCM would otherwise accept a truncated tag, which is easier to forge.
      const decipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES });
      decipher.setAAD(header);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    },
  };
}

/** HMAC-SHA256 of the E.164 number, for `phone_hmac` lookups and rate-limit keys. */
export function createPhoneHasher(secret: string) {
  const key = deriveKey(secret, 'phone-hmac');
  return (phone: string): Buffer => hmac(key, phone);
}
export type PhoneHasher = ReturnType<typeof createPhoneHasher>;

/** "+919876543210" → "+91 ••••• ••210". Only the last three digits are shown. */
export function maskPhone(phone: string): string {
  return `+91 ••••• ••${phone.slice(-3)}`;
}

// ---------------------------------------------------------------------------------------------
// OTPs: 6 digits from a CSPRNG, stored as HMAC(otp key, request id ‖ code).

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function createOtpHasher(secret: string) {
  const key = deriveKey(secret, 'otp');
  const hash = (requestId: string, code: string) => hmac(key, `${requestId}:${code}`);
  return {
    hash,
    matches(requestId: string, code: string, stored: Buffer): boolean {
      const candidate = hash(requestId, code);
      return candidate.length === stored.length && timingSafeEqual(candidate, stored);
    },
  };
}
export type OtpHasher = ReturnType<typeof createOtpHasher>;

// ---------------------------------------------------------------------------------------------
// Refresh tokens: 32 random bytes, base64url; stored as SHA-256 (256 random bits need no key).

export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

// ---------------------------------------------------------------------------------------------
// Referral codes (ADR 0200): 8 characters with no lookalikes (no 0/O, 1/I).

export const REFERRAL_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const REFERRAL_CODE_LENGTH = 8;

export function generateReferralCode(): string {
  let code = '';
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
    code += REFERRAL_ALPHABET[randomInt(0, REFERRAL_ALPHABET.length)];
  }
  return code;
}

/** Codes are entered case-insensitively; returns null for anything that can't be a code. */
export function normaliseReferralCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  const valid = new RegExp(`^[${REFERRAL_ALPHABET}]{${REFERRAL_CODE_LENGTH}}$`);
  return valid.test(code) ? code : null;
}

// ---------------------------------------------------------------------------------------------
// Pseudonymous keys for rate limits: device ids and IPs never appear in `rate_limits` as-is.

export function createKeyHasher(secret: string) {
  const key = deriveKey(secret, 'rate-limit');
  return (value: string): string => hmac(key, value).subarray(0, 16).toString('base64url');
}
export type KeyHasher = ReturnType<typeof createKeyHasher>;

// ---------------------------------------------------------------------------------------------
// Fraud markers (retention.md §7.3): keyed hashes of an erased account's install ids, kept 12
// months so a re-registered device earns no referral reward. Phone markers reuse `phone_hmac`.

export function createMarkerHasher(secret: string) {
  const key = deriveKey(secret, 'fraud-marker');
  return (installId: string): Buffer => hmac(key, installId);
}
export type MarkerHasher = ReturnType<typeof createMarkerHasher>;

/** Compares two secrets in constant time, whatever their lengths (webhook shared secrets). */
export function secretsMatch(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
