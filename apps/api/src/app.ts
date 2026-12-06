import { getHealth } from '@paisaroll/contracts';
import { createRouter, notFound } from './core/http';

/** The app API (api.paisaroll.com). Modules mount their routes here as WS2 and WS6 build them. */
export function createApp() {
  const app = createRouter();
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.notFound((c) => c.json(notFound(), 404));
  return app;
}

/** admin-api (admin.paisaroll.com, behind IAP). WS10 mounts the /admin routes here. */
export function createAdminApp() {
  const app = createRouter();
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.notFound((c) => c.json(notFound(), 404));
  return app;
}

/** worker: the Cloud Tasks target (push fan-out, exports, parse jobs). Not public. */
export function createWorkerApp() {
  const app = createRouter();
  app.openapi(getHealth, (c) => c.json({ status: 'ok' as const }, 200));
  app.notFound((c) => c.json(notFound(), 404));
  return app;
}
