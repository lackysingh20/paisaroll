import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

/** Types generated from `admin-openapi.json` (pnpm --filter @paisaroll/admin api:generate). */
export type Schemas = components['schemas'];
export type StaffRole = Schemas['StaffRole'];

/** A failure admin-api returned on purpose, or a network failure (status 0). */
export class ApiError extends Error {
  override name = 'ApiError';
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/**
 * Same origin as the console: the load balancer sends `/admin/*` to admin-api behind IAP, and the
 * IAP session cookie goes with each request. `fetch` is looked up per call so tests can stub it.
 */
export const api = createClient<paths>({
  baseUrl: globalThis.location?.origin ?? '',
  fetch: (request) => globalThis.fetch(request),
  credentials: 'same-origin',
  // Without this, IAP answers an expired session with a redirect to Google, which `fetch` can't
  // follow, so the console would say the server can't be reached. With it, IAP answers 401.
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

interface Envelope {
  error?: { code?: string; message?: string; requestId?: string };
}

/** Resolves to the body, or throws `ApiError` with the contract's code and plain message. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await call;
  } catch {
    throw new ApiError(0, 'network_error', "We couldn't reach the server. Check your connection.");
  }
  if (!result.response.ok) {
    const body = (result.error ?? {}) as Envelope;
    throw new ApiError(
      result.response.status,
      // IAP's own 401 has no body of ours.
      body.error?.code ?? (result.response.status === 401 ? 'unauthorized' : 'internal_error'),
      body.error?.message ?? 'Something went wrong. Please try again.',
      body.error?.requestId,
    );
  }
  return result.data as T;
}
