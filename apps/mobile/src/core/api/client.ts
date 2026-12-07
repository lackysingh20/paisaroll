import createClient from 'openapi-fetch';

import { createAuthFetch, type AuthFetchDeps } from './auth-fetch';
import type { paths } from './schema';

/** The API host. Set EXPO_PUBLIC_API_URL for staging or a local server. */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.paisaroll.com';

export type ApiClient = ReturnType<typeof createClient<paths>>;

/** A typed client for the app API (packages/contracts/openapi/openapi.json). */
export function createApiClient(deps: AuthFetchDeps): ApiClient {
  return createClient<paths>({ baseUrl: deps.baseUrl, fetch: createAuthFetch(deps) });
}
