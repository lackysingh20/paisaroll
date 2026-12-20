import { NETWORK_ERROR, type ErrorShown } from '@/core/telemetry/screens';
import type { RemoteState } from '@/features/spends/data/remote';

/** Server codes where trying again can help: too many tries or a server fault (5xx). */
const RETRYABLE = new Set(['timeout', 'rate_limited', 'internal_error', 'config_unavailable']);

/**
 * What a `useRemote` load error says for `error_shown`. The state keeps the code but not the HTTP
 * status, so `retryable` comes from the code (PROPOSED: the codes above and `http_5xx`).
 */
export function remoteErrorShown(state: RemoteState<unknown>): ErrorShown | null {
  if (state.kind === 'offline') return NETWORK_ERROR;
  if (state.kind !== 'error') return null;
  return { code: state.code, retryable: RETRYABLE.has(state.code) || /^http_5/.test(state.code) };
}
