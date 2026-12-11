import { generateKeyPairSync, sign, type JsonWebKey, type KeyObject } from 'node:crypto';
import { IAP_ISSUER } from '../../src/admin/iap';

export const TEST_IAP_AUDIENCE = '/projects/123456789/global/backendServices/987654321';

/** Stands in for Google's IAP signer: an ES256 key pair and its published JWK set. */
export class FakeIap {
  readonly kid: string;
  private readonly privateKey: KeyObject;
  readonly jwk: JsonWebKey;

  constructor(kid = 'test-key-1') {
    this.kid = kid;
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.privateKey = privateKey;
    this.jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };
  }

  /** The JWK set the verifier fetches. */
  readonly fetchJwks = async () => ({ keys: [this.jwk] });

  /** A signed assertion. `now` is in seconds; claims and header can be overridden. */
  assertion(
    identity: { sub: string; email: string },
    now: number,
    overrides: { claims?: Record<string, unknown>; header?: Record<string, unknown> } = {},
  ): string {
    const header = { alg: 'ES256', typ: 'JWT', kid: this.kid, ...overrides.header };
    const claims = {
      iss: IAP_ISSUER,
      aud: TEST_IAP_AUDIENCE,
      iat: now,
      exp: now + 600,
      sub: identity.sub,
      email: identity.email,
      ...overrides.claims,
    };
    const h = Buffer.from(JSON.stringify(header)).toString('base64url');
    const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const sig = sign('sha256', Buffer.from(`${h}.${p}`), {
      key: this.privateKey,
      dsaEncoding: 'ieee-p1363',
    });
    return `${h}.${p}.${sig.toString('base64url')}`;
  }
}
