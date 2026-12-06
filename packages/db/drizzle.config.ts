import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes SQL migrations from the schema. It needs no database connection.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
  casing: 'snake_case',
  strict: true,
  verbose: true,
});
