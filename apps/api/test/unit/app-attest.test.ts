import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APPLE_APP_ATTEST_ROOT_PEM,
  createAppAttestVerifier,
  decodeCbor,
} from '../../src/modules/devices/app-attest';

const APP_ID = 'TEAM123456.com.paisaroll.app';
const CHALLENGE = '0193a1b2-7c1a-7b3e-9f00-2a5b6c7d8e9f';
const sha256 = (d: Buffer | string) => createHash('sha256').update(d).digest();

/** Minimal CBOR encoder for the test fixture (maps, arrays, text, bytes). */
function cbor(value: unknown): Buffer {
  const head = (major: number, n: number) =>
    n < 24
      ? Buffer.from([(major << 5) | n])
      : n < 256
        ? Buffer.from([(major << 5) | 24, n])
        : Buffer.from([(major << 5) | 25, n >> 8, n & 0xff]);
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  if (typeof value === 'string')
    return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)]);
  if (Array.isArray(value)) return Buffer.concat([head(4, value.length), ...value.map(cbor)]);
  const entries = Object.entries(value as Record<string, unknown>);
  return Buffer.concat([
    head(5, entries.length),
    ...entries.flatMap(([k, v]) => [cbor(k), cbor(v)]),
  ]);
}

/**
 * Builds an App Attest attestation object signed by a throwaway root, the way a device would:
 * credential key → authData → nonce → credential certificate carrying the nonce extension.
 */
function buildFixture(dir: string, options: { aaguid: Buffer; appId: string }) {
  const ssl = (...args: string[]) => execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' });
  const ext = (name: string, lines: string[]) => writeFileSync(join(dir, name), lines.join('\n'));

  ssl('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', 'root.key');
  ssl('req', '-new', '-key', 'root.key', '-subj', '/CN=Test App Attest Root', '-out', 'root.csr');
  ext('ca.ext', ['basicConstraints=critical,CA:true', 'keyUsage=critical,keyCertSign']);
  ssl(
    'x509',
    '-req',
    '-in',
    'root.csr',
    '-signkey',
    'root.key',
    '-days',
    '3650',
    '-extfile',
    'ca.ext',
    '-out',
    'root.pem',
  );

  ssl('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', 'int.key');
  ssl('req', '-new', '-key', 'int.key', '-subj', '/CN=Test App Attest CA 1', '-out', 'int.csr');
  ssl(
    'x509',
    '-req',
    '-in',
    'int.csr',
    '-CA',
    'root.pem',
    '-CAkey',
    'root.key',
    '-set_serial',
    '2',
    '-days',
    '3650',
    '-extfile',
    'ca.ext',
    '-out',
    'int.pem',
  );

  ssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', 'leaf.key');
  const jwk = createPublicKey(readFileSync(join(dir, 'leaf.key'))).export({ format: 'jwk' });
  const point = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(jwk.x!, 'base64url'),
    Buffer.from(jwk.y!, 'base64url'),
  ]);
  const keyId = sha256(point);

  const idLength = Buffer.alloc(2);
  idLength.writeUInt16BE(keyId.length);
  const authData = Buffer.concat([
    sha256(options.appId),
    Buffer.from([0x40]), // flags: attested credential data
    Buffer.alloc(4), // counter 0
    options.aaguid,
    idLength,
    keyId,
    Buffer.from([0xa0]), // credential public key (not read by the verifier)
  ]);
  const nonce = sha256(Buffer.concat([authData, sha256(CHALLENGE)]));
  ext('leaf.ext', [
    `1.2.840.113635.100.8.2=DER:3026A1240420${nonce.toString('hex').toUpperCase()}`,
  ]);
  ssl('req', '-new', '-key', 'leaf.key', '-subj', '/CN=credential', '-out', 'leaf.csr');
  ssl(
    'x509',
    '-req',
    '-in',
    'leaf.csr',
    '-CA',
    'int.pem',
    '-CAkey',
    'int.key',
    '-set_serial',
    '3',
    '-days',
    '30',
    '-extfile',
    'leaf.ext',
    '-out',
    'leaf.pem',
  );

  const der = (name: string) => Buffer.from(new X509Certificate(readFileSync(join(dir, name))).raw);
  const attestation = cbor({
    fmt: 'apple-appattest',
    attStmt: { x5c: [der('leaf.pem'), der('int.pem')], receipt: Buffer.from('receipt') },
    authData,
  });
  return {
    token: attestation.toString('base64'),
    rootPem: readFileSync(join(dir, 'root.pem'), 'utf8'),
  };
}

describe('App Attest attestation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'app-attest-'));
  let dev: ReturnType<typeof buildFixture>;
  let prod: ReturnType<typeof buildFixture>;

  beforeAll(() => {
    dev = buildFixture(dir, { aaguid: Buffer.from('appattestdevelop'), appId: APP_ID });
    prod = buildFixture(dir, {
      aaguid: Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]),
      appId: APP_ID,
    });
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('pins the Apple App Attestation Root CA', () => {
    const root = new X509Certificate(APPLE_APP_ATTEST_ROOT_PEM);
    expect(root.subject).toContain('Apple App Attestation Root CA');
    expect(root.fingerprint256).toBe(
      '1C:B9:82:3B:A2:8B:A6:AD:2D:33:A0:06:94:1D:E2:AE:4F:51:3E:F1:D4:E8:31:B9:F7:E0:FA:7B:62:42:C9:32',
    );
  });

  it('passes a valid attestation for this challenge', async () => {
    const verifier = createAppAttestVerifier({
      appId: APP_ID,
      allowDevelopment: false,
      rootPem: prod.rootPem,
    });
    expect(await verifier.verify(prod.token, CHALLENGE)).toBe('passed');
  });

  it('accepts the development environment only outside prod', async () => {
    const nonProd = createAppAttestVerifier({
      appId: APP_ID,
      allowDevelopment: true,
      rootPem: dev.rootPem,
    });
    const prodOnly = createAppAttestVerifier({
      appId: APP_ID,
      allowDevelopment: false,
      rootPem: dev.rootPem,
    });
    expect(await nonProd.verify(dev.token, CHALLENGE)).toBe('passed');
    expect(await prodOnly.verify(dev.token, CHALLENGE)).toBe('failed');
  });

  it('fails another challenge, another app or another root', async () => {
    const verifier = createAppAttestVerifier({
      appId: APP_ID,
      allowDevelopment: false,
      rootPem: prod.rootPem,
    });
    expect(await verifier.verify(prod.token, 'another-otp-request')).toBe('failed');
    const otherApp = createAppAttestVerifier({
      appId: 'TEAM999999.com.paisaroll.app',
      allowDevelopment: false,
      rootPem: prod.rootPem,
    });
    expect(await otherApp.verify(prod.token, CHALLENGE)).toBe('failed');
    const apple = createAppAttestVerifier({ appId: APP_ID, allowDevelopment: false });
    expect(await apple.verify(prod.token, CHALLENGE)).toBe('failed');
  });

  it('fails expired certificates and garbage without throwing', async () => {
    const later = createAppAttestVerifier({
      appId: APP_ID,
      allowDevelopment: false,
      rootPem: prod.rootPem,
      now: () => new Date(Date.now() + 60 * 24 * 3600 * 1000),
    });
    expect(await later.verify(prod.token, CHALLENGE)).toBe('failed');
    const verifier = createAppAttestVerifier({
      appId: APP_ID,
      allowDevelopment: false,
      rootPem: prod.rootPem,
    });
    expect(await verifier.verify('bm90IGNib3I=', CHALLENGE)).toBe('failed');
  });

  it('decodes the CBOR it needs', () => {
    expect(decodeCbor(cbor({ a: [Buffer.from([1, 2]), 'x'] }))).toEqual({
      a: [Buffer.from([1, 2]), 'x'],
    });
    expect(decodeCbor(Buffer.from([0x18, 200]))).toBe(200);
    expect(decodeCbor(Buffer.from([0x20]))).toBe(-1);
    expect(() => decodeCbor(Buffer.from([0x01, 0x02]))).toThrow(/trailing/);
  });
});
