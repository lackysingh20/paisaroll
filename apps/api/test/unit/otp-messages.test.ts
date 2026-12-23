import { describe, expect, it } from 'vitest';
import { errors } from '../../src/core/errors';

// prd-v1.md §5.3 and auth-sessions.md §10 (wrong code). The app shows the message as it is.
describe('OTP wrong-code message', () => {
  it('a wrong code says how many tries are left', () => {
    expect(errors.otpInvalid(2).message).toBe("That code didn't match. 2 tries left.");
    expect(errors.otpInvalid(1).message).toBe("That code didn't match. 1 try left.");
  });
});
