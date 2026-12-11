import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes SQL migrations for the phone's database and inlines them into
// src/core/db/migrations.ts. It needs no database connection.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/core/db/schema.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
});
