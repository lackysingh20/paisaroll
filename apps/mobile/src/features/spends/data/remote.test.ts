import * as Crypto from 'expo-crypto';

import { ApiError } from '@/core/api';
import { TransportError } from '@/core/api/errors';

import { loadFailure, newIdempotencyKey } from './remote';

describe('newIdempotencyKey', () => {
  // Hermes has no Web Crypto `crypto.randomUUID`, so a key from it throws on the phone before the
  // request is sent (bill mark-paid and goal deposits did nothing in the nightly e2e run).
  it('comes from expo-crypto, which works on the phone', () => {
    jest.mocked(Crypto.randomUUID).mockReturnValueOnce('0193a1b2-7c1a-4b3e-9f00-2a5b6c7d8e9f');
    expect(newIdempotencyKey()).toBe('0193a1b2-7c1a-4b3e-9f00-2a5b6c7d8e9f');
  });
});

// WS-8 "reminders-and-errors": a load error keeps the HTTP status, so `retryable` is right.
const failureOf = (e: unknown) => {
  const state = loadFailure(e);
  return state.kind === 'error' ? state.failure : null;
};

describe('loadFailure', () => {
  it('keeps the code, the server’s message and a status-based retryable', () => {
    expect(loadFailure(new ApiError(503, 'maintenance', 'Back soon.'))).toEqual({
      kind: 'error',
      code: 'maintenance',
      message: 'Back soon.',
      failure: { code: 'maintenance', retryable: true },
    });
    expect(failureOf(new ApiError(429, 'too_many', 'Slow down.'))).toEqual({
      code: 'too_many',
      retryable: true,
    });
    expect(failureOf(new ApiError(404, 'goal_not_found', ''))).toEqual({
      code: 'goal_not_found',
      retryable: false,
    });
  });

  it('is offline when the server couldn’t be reached', () => {
    expect(loadFailure(new TransportError('network'))).toEqual({ kind: 'offline' });
    expect(loadFailure(new Error('boom'))).toEqual({ kind: 'offline' });
  });
});
