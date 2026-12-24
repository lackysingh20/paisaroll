import type { components } from './schema';

type ErrorBody = components['schemas']['ErrorResponse'];

/** One error type for every API failure (api.md rule 4). `message` is safe to show to users. */
export class ApiError extends Error {
  /** What was thrown underneath, for crash reports. Never shown to users. */
  readonly cause?: unknown;

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    cause?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.cause = cause;
  }
}

/**
 * A request that got no answer: the server couldn't be reached, it took too long, or the caller
 * cancelled it. Only `platformFetch` throws it, so anything else thrown below `unwrap` is a bug,
 * never "offline".
 */
export class TransportError extends Error {
  readonly cause?: unknown;

  constructor(
    readonly kind: 'network' | 'timeout' | 'aborted',
    cause?: unknown,
  ) {
    super(kind);
    this.name = 'TransportError';
    this.cause = cause;
  }
}

export function isErrorBody(body: unknown): body is ErrorBody {
  const error = (body as ErrorBody | undefined)?.error;
  return typeof error?.code === 'string' && typeof error.message === 'string';
}

export function toApiError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    return new ApiError(status, body.error.code, body.error.message, body.error.requestId);
  }
  return new ApiError(status, `http_${status}`, '');
}

/**
 * Returns `data` or throws an ApiError, so callers (and TanStack Query) see one shape.
 * No answer becomes code `network`, `timeout` or `aborted`; anything else thrown is `unknown`.
 */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await call;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof TransportError) throw new ApiError(0, error.kind, '', undefined, error);
    throw new ApiError(0, 'unknown', '', undefined, error);
  }
  if (result.error !== undefined || !result.response.ok) {
    throw toApiError(result.response.status, result.error);
  }
  return result.data as T;
}
