import { serve } from '@hono/node-server';
import { readPort } from './env';

/** Serves an app on $PORT and drains in-flight requests on SIGTERM (Cloud Run gives 10 s). */
export function serveApp(
  name: string,
  app: { fetch: (request: Request) => Response | Promise<Response> },
) {
  const port = readPort();
  const server = serve({ fetch: app.fetch, port }, () => {
    console.warn(JSON.stringify({ severity: 'INFO', message: `${name} listening`, port }));
  });
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
  });
}
