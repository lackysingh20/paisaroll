import * as Crypto from 'expo-crypto';

import { newIdempotencyKey } from './remote';

describe('newIdempotencyKey', () => {
  // Hermes has no Web Crypto `crypto.randomUUID`, so a key from it throws on the phone before the
  // request is sent (bill mark-paid and goal deposits did nothing in the nightly e2e run).
  it('comes from expo-crypto, which works on the phone', () => {
    jest.mocked(Crypto.randomUUID).mockReturnValueOnce('0193a1b2-7c1a-4b3e-9f00-2a5b6c7d8e9f');
    expect(newIdempotencyKey()).toBe('0193a1b2-7c1a-4b3e-9f00-2a5b6c7d8e9f');
  });
});
