import { defineConfig } from 'vitest/config';

// Unit tests need nothing. Integration tests share one Postgres 17 container (Testcontainers,
// master plan §6) with the real migrations applied once; files run one at a time and each test
// starts from empty tables.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['test/*.test.ts', 'test/unit/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/integration/**/*.test.ts'],
          globalSetup: ['test/support/postgres.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 180_000,
        },
      },
    ],
  },
});
