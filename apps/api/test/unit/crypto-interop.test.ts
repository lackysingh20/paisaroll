import { describe, expect, it } from 'vitest';
import { createPhoneCipher, createPhoneHasher } from '../../src/core/crypto';
import { createJwt } from '../../src/core/jwt';
import { FakeClock } from '../support/config';

/**
 * MASVS-CRYPTO-1: our token, phone cipher and phone hash are plain RFC 5869, RFC 7515 and
 * AES-GCM. Each value is checked here by Web Crypto, from the secret up, with none of
 * `core/crypto.ts` or `core/jwt.ts` involved in the check. A change that is only consistent with
 * itself (a wrong HKDF label, a truncated MAC, a home-made mode) fails.
 */
const SECRET = 'k'.repeat(64);
const PHONE = '+919876543210';
const { subtle } = globalThis.crypto;
const utf8 = (text: string) => new TextEncoder().encode(text);

/** HKDF-SHA-256 with an empty salt and the stored label, by Web Crypto. */
async function derive(purpose: string, algorithm: HmacImportParams | 'AES-GCM', use: KeyUsage) {
  const base = await subtle.importKey('raw', utf8(SECRET), 'HKDF', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(),
      info: utf8(`paisaroll/${purpose}/v1`),
    },
    base,
    256,
  );
  return subtle.importKey('raw', bits, algorithm, false, [use]);
}

const HMAC: HmacImportParams = { name: 'HMAC', hash: 'SHA-256' };
const bytes = (value: Buffer | string) =>
  new Uint8Array(typeof value === 'string' ? Buffer.from(value, 'base64url') : value);

describe('our crypto against Web Crypto', () => {
  it('signs access tokens as standard HS256 (RFC 7515)', async () => {
    const clock = new FakeClock();
    const token = createJwt({ current: SECRET, clock }).sign({ sub: 'u', sid: 's', did: 'd' });
    const [header, payload, signature] = token.split('.') as [string, string, string];
    const key = await derive('jwt', HMAC, 'verify');
    const input = utf8(`${header}.${payload}`);
    expect(bytes(signature)).toHaveLength(32);
    expect(await subtle.verify('HMAC', key, bytes(signature), input)).toBe(true);
    expect(await subtle.verify('HMAC', key, bytes(signature), utf8(`${header}.x`))).toBe(false);
  });

  it('accepts a token signed elsewhere with the same key and refuses its claims changed', async () => {
    const clock = new FakeClock();
    const jwt = createJwt({ current: SECRET, clock });
    const [header, payload] = jwt.sign({ sub: 'u', sid: 's', did: 'd' }).split('.') as [
      string,
      string,
    ];
    const key = await derive('jwt', HMAC, 'sign');
    const mac = await subtle.sign('HMAC', key, utf8(`${header}.${payload}`));
    const signature = Buffer.from(mac).toString('base64url');
    expect(jwt.verify(`${header}.${payload}.${signature}`)).toEqual({
      sub: 'u',
      sid: 's',
      did: 'd',
    });
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as object;
    const other = Buffer.from(JSON.stringify({ ...claims, sub: 'v' })).toString('base64url');
    expect(() => jwt.verify(`${header}.${other}.${signature}`)).toThrow();
  });

  it('hashes phone numbers as standard HMAC-SHA-256', async () => {
    const key = await derive('phone-hmac', HMAC, 'verify');
    const stored = bytes(createPhoneHasher(SECRET)(PHONE));
    expect(await subtle.verify('HMAC', key, stored, utf8(PHONE))).toBe(true);
  });

  it('encrypts phone numbers as standard AES-256-GCM with the header authenticated', async () => {
    const key = await derive('phone-enc', 'AES-GCM', 'decrypt');
    const blob = bytes(createPhoneCipher(SECRET).encrypt(PHONE));
    const open = (additionalData: Uint8Array<ArrayBuffer>) =>
      subtle.decrypt(
        { name: 'AES-GCM', iv: blob.slice(5, 17), additionalData, tagLength: 128 },
        key,
        blob.slice(17),
      );
    expect(new TextDecoder().decode(await open(blob.slice(0, 5)))).toBe(PHONE);
    await expect(open(new Uint8Array(5))).rejects.toThrow();
  });
});
