import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    pool: 'forks',
    maxWorkers: 1,
    include: ['test/unit/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    passWithNoTests: true,
    coverage: {
      enabled: false,
    },
  },
});
