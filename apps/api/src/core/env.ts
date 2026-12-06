import { z } from 'zod';

/**
 * Environment contract shared with infra/terraform (WS4). Secrets arrive as env vars from
 * Secret Manager. Each entry file reads only what it needs.
 */
const Port = z.coerce.number().int().min(1).max(65535).default(8080);

export function readPort(env: NodeJS.ProcessEnv = process.env) {
  return Port.parse(env.PORT);
}

const DbEnv = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().default(5432),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_SSL: z.enum(['disable', 'require']).default('require'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
});

export function readDbConfig(env: NodeJS.ProcessEnv = process.env) {
  const e = DbEnv.parse(env);
  return {
    host: e.DB_HOST,
    port: e.DB_PORT,
    database: e.DB_NAME,
    user: e.DB_USER,
    password: e.DB_PASSWORD,
    max: e.DB_POOL_MAX,
    // Cloud SQL private IP with "require": encrypted, server certificate not pinned.
    ssl: e.DB_SSL === 'require' ? { rejectUnauthorized: false } : false,
  };
}
