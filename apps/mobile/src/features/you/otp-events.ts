import { useMemo, useRef } from 'react';

import { ApiError } from '@/core/api';
import { track } from '@/core/telemetry';
import type { ClientEventValues } from '@/core/telemetry/events';

type Context = ClientEventValues['otp_requested']['context'];
const REASONS: Record<string, ClientEventValues['otp_failed']['reason']> = {
  otp_invalid: 'wrong',
  otp_expired: 'expired',
  otp_locked: 'locked',
  otp_rate_limited: 'rate_limited',
  rate_limited: 'rate_limited',
};

/**
 * `otp_verified` and `otp_failed` (events.md §4.3) for a screen that sends the code with its own
 * request. Only a refusal of the code is a failure: no connection says nothing about it.
 */
export function useOtpEvents(context: Context) {
  const tries = useRef(0);
  return useMemo(
    () => ({
      verified: () =>
        track('otp_verified', { attempt_n: tries.current + 1, is_new_user: false, context }),
      failed: (e: unknown) => {
        const reason = e instanceof ApiError ? REASONS[e.code] : undefined;
        if (reason) track('otp_failed', { reason, attempt_n: ++tries.current });
      },
    }),
    [context],
  );
}
