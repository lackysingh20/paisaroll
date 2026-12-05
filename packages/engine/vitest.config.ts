import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text', 'json-summary', 'html'],
      // WS-1 brief: 100% branch coverage on allocation, score and identity.
      thresholds: {
        'src/allocation.ts': { branches: 100, statements: 100, functions: 100, lines: 100 },
        'src/assessment/score.ts': { branches: 100, statements: 100, functions: 100, lines: 100 },
        'src/assessment/identity.ts': {
          branches: 100,
          statements: 100,
          functions: 100,
          lines: 100,
        },
      },
    },
  },
});
