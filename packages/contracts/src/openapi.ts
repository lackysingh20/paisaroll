import { OpenAPIHono, type RouteConfig } from '@hono/zod-openapi';

export const CONTRACTS_VERSION = '0.1.0';

type SecurityScheme = Parameters<OpenAPIHono['openAPIRegistry']['registerComponent']>[2];

interface DocumentOptions {
  title: string;
  description: string;
  server: string;
  routes: readonly RouteConfig[];
  securitySchemes: Record<string, SecurityScheme>;
}

/** Builds an OpenAPI 3.1 document from routes, without handlers or a running server. */
export function buildDocument(options: DocumentOptions) {
  const app = new OpenAPIHono();
  for (const [name, scheme] of Object.entries(options.securitySchemes)) {
    app.openAPIRegistry.registerComponent('securitySchemes', name, scheme);
  }
  for (const route of options.routes) {
    app.openAPIRegistry.registerPath(route);
  }
  return app.getOpenAPI31Document({
    openapi: '3.1.0',
    info: { title: options.title, version: CONTRACTS_VERSION, description: options.description },
    servers: [{ url: options.server }],
  });
}
