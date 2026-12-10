/** admin-api's public surface, for `createAdminApp` (app.ts) and the admin entry file. */
export type { AdminDeps } from './deps';
export { createIapVerifier, type IapVerifier } from './iap';
export { createAdminRoutes } from './routes';
