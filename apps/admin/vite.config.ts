import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    // Local development: admin-api from `pnpm --filter @paisaroll/api exec tsx test/support/admin-dev.ts` (WS-10 status).
    proxy: { '/admin': 'http://127.0.0.1:8081' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
  },
});
