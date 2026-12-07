import { createHash, X509Certificate } from 'node:crypto';
import type { AttestationResult } from './attestation';

/**
 * iOS App Attest: validating the key attestation, following Apple's "Validating apps that connect
 * to your server" (developer.apple.com/documentation/devicecheck). The token is the base64
 * attestation object; the challenge is the OTP request id (clientDataHash = SHA-256(challenge)).
 */

/**
 * Apple App Attestation Root CA, from apple.com/certificateauthority (valid 2020-03-18 to 2045-03-15).
 * SHA-256 fingerprint 1C:B9:82:3B:A2:8B:A6:AD:2D:33:A0:06:94:1D:E2:AE:4F:51:3E:F1:D4:E8:31:B9:F7:E0:FA:7B:62:42:C9:32
 */
export const APPLE_APP_ATTEST_ROOT_PEM = `-----BEGIN CERTIFICATE-----
MIICITCCAaegAwIBAgIQC/O+DvHN0uD7jG5yH2IXmDAKBggqhkjOPQQDAzBSMSYw
JAYDVQQDDB1BcHBsZSBBcHAgQXR0ZXN0YXRpb24gUm9vdCBDQTETMBEGA1UECgwK
QXBwbGUgSW5jLjETMBEGA1UECAwKQ2FsaWZvcm5pYTAeFw0yMDAzMTgxODMyNTNa
Fw00NTAzMTUwMDAwMDBaMFIxJjAkBgNVBAMMHUFwcGxlIEFwcCBBdHRlc3RhdGlv
biBSb290IENBMRMwEQYDVQQKDApBcHBsZSBJbmMuMRMwEQYDVQQIDApDYWxpZm9y
bmlhMHYwEAYHKoZIzj0CAQYFK4EEACIDYgAERTHhmLW07ATaFQIEVwTtT4dyctdh
NbJhFs/Ii2FdCgAHGbpphY3+d8qjuDngIN3WVhQUBHAoMeQ/cLiP1sOUtgjqK9au
Yen1mMEvRq9Sk3Jm5X8U62H+xTD3FE9TgS41o0IwQDAPBgNVHRMBAf8EBTADAQH/
MB0GA1UdDgQWBBSskRBTM72+aEH/pwyp5frq5eWKoTAOBgNVHQ8BAf8EBAMCAQYw
CgYIKoZIzj0EAwMDaAAwZQIwQgFGnByvsiVbpTKwSga0kP0e8EeDS4+sQmTvb7vn
53O5+FRXgeLhpJ06ysC5PrOyAjEAp5U4xDgEgllF7En3VcE3iexZZtKeYnpqtijV
oyFraWVIyd/dganmrduC1bmTBGwD
-----END CERTIFICATE-----
`;

/** DER of OID 1.2.840.113635.100.8.2, the credential certificate's nonce extension. */
const NONCE_OID = Buffer.from('06092a864886f763640802', 'hex');
const AAGUID_PROD = Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]);
const AAGUID_DEV = Buffer.from('appattestdevelop');

export interface AppAttestOptions {
  /** TEAMID.com.paisaroll.app */
  appId: string;
  /** Accept the development environment's AAGUID (non-prod only). */
  allowDevelopment: boolean;
  rootPem?: string;
  now?: () => Date;
}

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest();

export function createAppAttestVerifier(options: AppAttestOptions) {
  const root = new X509Certificate(options.rootPem ?? APPLE_APP_ATTEST_ROOT_PEM);
  const now = options.now ?? (() => new Date());
  return {
    async verify(token: string, challenge: string): Promise<AttestationResult> {
      try {
        return check(Buffer.from(token, 'base64'), challenge) ? 'passed' : 'failed';
      } catch {
        return 'failed';
      }
    },
  };

  function check(raw: Buffer, challenge: string): boolean {
    const obj = decodeCbor(raw) as {
      fmt?: unknown;
      attStmt?: { x5c?: unknown };
      authData?: unknown;
    };
    const x5c = obj.attStmt?.x5c;
    if (obj.fmt !== 'apple-appattest' || !Array.isArray(x5c) || x5c.length < 2) return false;
    if (!Buffer.isBuffer(obj.authData) || !x5c.every(Buffer.isBuffer)) return false;
    const authData = obj.authData;

    // 1. The chain: credential certificate → intermediate → Apple's root, all currently valid.
    const leaf = new X509Certificate(x5c[0] as Buffer);
    const intermediate = new X509Certificate(x5c[1] as Buffer);
    const at = now().getTime();
    for (const cert of [leaf, intermediate]) {
      if (Date.parse(cert.validFrom) > at || Date.parse(cert.validTo) < at) return false;
    }
    if (!leaf.checkIssued(intermediate) || !leaf.verify(intermediate.publicKey)) return false;
    if (!intermediate.checkIssued(root) || !intermediate.verify(root.publicKey)) return false;

    // 2–4. nonce = SHA-256(authData ‖ SHA-256(challenge)) must equal the certificate's extension.
    const nonce = sha256(Buffer.concat([authData, sha256(challenge)]));
    const certNonce = extensionNonce(Buffer.from(leaf.raw));
    if (!certNonce || !certNonce.equals(nonce)) return false;

    // 5. The key id is SHA-256 of the credential's public key (uncompressed EC point).
    const jwk = leaf.publicKey.export({ format: 'jwk' });
    if (!jwk.x || !jwk.y) return false;
    const point = Buffer.concat([
      Buffer.from([0x04]),
      Buffer.from(jwk.x, 'base64url'),
      Buffer.from(jwk.y, 'base64url'),
    ]);
    const keyId = sha256(point);

    // 6–9. authData: RP ID hash, counter 0, AAGUID for the environment, credential id = key id.
    if (authData.length < 55) return false;
    if (!authData.subarray(0, 32).equals(sha256(options.appId))) return false;
    if (authData.readUInt32BE(33) !== 0) return false;
    const aaguid = authData.subarray(37, 53);
    if (!aaguid.equals(AAGUID_PROD) && !(options.allowDevelopment && aaguid.equals(AAGUID_DEV))) {
      return false;
    }
    const idLength = authData.readUInt16BE(53);
    const credentialId = authData.subarray(55, 55 + idLength);
    return credentialId.equals(keyId);
  }
}

// ---------------------------------------------------------------------------------------------
// Minimal readers: just enough CBOR (RFC 8949) and DER for an attestation object.

/** Decodes the CBOR subset an attestation object uses: maps, arrays, strings, integers. */
export function decodeCbor(buf: Buffer): unknown {
  let pos = 0;
  const length = (info: number): number => {
    if (info < 24) return info;
    if (info === 24) return buf.readUInt8(pos++);
    if (info === 25) return ((pos += 2), buf.readUInt16BE(pos - 2));
    if (info === 26) return ((pos += 4), buf.readUInt32BE(pos - 4));
    throw new Error('cbor: unsupported length');
  };
  const item = (): unknown => {
    const initial = buf.readUInt8(pos++);
    const major = initial >> 5;
    const n = length(initial & 0x1f);
    switch (major) {
      case 0:
        return n;
      case 1:
        return -1 - n;
      case 2:
        return ((pos += n), Buffer.from(buf.subarray(pos - n, pos)));
      case 3:
        return ((pos += n), buf.toString('utf8', pos - n, pos));
      case 4:
        return Array.from({ length: n }, item);
      case 5: {
        const map: Record<string, unknown> = {};
        for (let i = 0; i < n; i++) map[String(item())] = item();
        return map;
      }
      default:
        throw new Error('cbor: unsupported type');
    }
  };
  const value = item();
  if (pos !== buf.length) throw new Error('cbor: trailing bytes');
  return value;
}

interface Tlv {
  tag: number;
  value: Buffer;
  end: number;
}

function readTlv(buf: Buffer, at: number): Tlv {
  const tag = buf.readUInt8(at);
  let len = buf.readUInt8(at + 1);
  let start = at + 2;
  if (len & 0x80) {
    const bytes = len & 0x7f;
    len = buf.readUIntBE(start, bytes);
    start += bytes;
  }
  return { tag, value: buf.subarray(start, start + len), end: start + len };
}

/** The nonce in extension 1.2.840.113635.100.8.2: SEQUENCE { [1] { OCTET STRING nonce } }. */
export function extensionNonce(certDer: Buffer): Buffer | null {
  const at = certDer.indexOf(NONCE_OID);
  if (at < 0) return null;
  let next = readTlv(certDer, at);
  let tlv = readTlv(certDer, next.end);
  if (tlv.tag === 0x01) tlv = readTlv(certDer, tlv.end); // optional "critical" flag
  if (tlv.tag !== 0x04) return null;
  const seq = readTlv(tlv.value, 0);
  if (seq.tag !== 0x30) return null;
  next = readTlv(seq.value, 0);
  if (next.tag !== 0xa1) return null;
  const octets = readTlv(next.value, 0);
  return octets.tag === 0x04 ? Buffer.from(octets.value) : null;
}
